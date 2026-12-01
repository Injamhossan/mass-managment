import Decimal from 'decimal.js';
import type {
  MemberAccountingRow,
  MonthlyAccountingSummary,
  SettlementRecordRow,
} from '@/types/accounting.types';
import type { CollectionRow } from '@/types/collection.types';
import type {
  CategoryExpenseSummary,
  ExpenseCategoryRow,
  ExpenseRow,
  GroceryContributorSummary,
} from '@/types/expense.types';
import type { MealEntryRow } from '@/types/meal.types';
import type { HouseMemberRow, MonthlyPeriodRow } from '@/types/member.types';
import type { SettlementStatus, SharedExpensePolicy } from '@/types/database.types';

// Configure high-precision decimal arithmetic (zero IEEE-754 floating-point drift)
const Money = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

const ZERO = new Money(0);
const HUNDRED = new Money(100);

function D(val: string | number | Decimal | null | undefined): Decimal {
  if (val === null || val === undefined || val === '') return ZERO;
  try {
    const parsed = new Money(val);
    return parsed.isFinite() ? parsed : ZERO;
  } catch {
    return ZERO;
  }
}

/**
 * Largest Remainder (Hamilton) cent apportionment.
 * Guarantees sum(allocated) === totalAmount down to the exact cent (0.01)
 * with deterministic tie-breaking by memberId.
 */
export function allocateAmountByWeights(
  totalAmount: Decimal,
  weights: Array<{ id: string; weight: Decimal }>
): Map<string, Decimal> {
  const result = new Map<string, Decimal>();
  for (const item of weights) {
    result.set(item.id, ZERO);
  }

  if (totalAmount.lessThanOrEqualTo(0) || weights.length === 0) {
    return result;
  }

  const totalWeight = weights.reduce((acc, w) => acc.plus(w.weight), ZERO);
  if (totalWeight.lessThanOrEqualTo(0)) {
    return result;
  }

  const totalCents = totalAmount.times(HUNDRED).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  const shares = weights.map((item) => {
    const exactCents = totalCents.times(item.weight).dividedBy(totalWeight);
    const floorCents = exactCents.floor();
    const remainder = exactCents.minus(floorCents);
    return {
      id: item.id,
      floorCents,
      remainder,
    };
  });

  const allocatedFloorCents = shares.reduce((acc, s) => acc.plus(s.floorCents), ZERO);
  let residualCents = totalCents.minus(allocatedFloorCents).toNumber();

  // Sort by largest fractional remainder descending, then deterministic id ascending
  const sorted = [...shares].sort((a, b) => {
    const diff = b.remainder.comparedTo(a.remainder);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const finalCents = new Map<string, Decimal>();
  for (const s of sorted) {
    let cents = s.floorCents;
    if (residualCents > 0) {
      cents = cents.plus(1);
      residualCents -= 1;
    } else if (residualCents < 0) {
      cents = cents.minus(1);
      residualCents += 1;
    }
    finalCents.set(s.id, cents);
  }

  for (const [id, cents] of finalCents.entries()) {
    result.set(id, cents.dividedBy(HUNDRED).toDecimalPlaces(2, Decimal.ROUND_HALF_UP));
  }

  return result;
}

export interface CalculateAccountingInput {
  period: Pick<MonthlyPeriodRow, 'id' | 'label' | 'shared_expense_policy'>;
  members: HouseMemberRow[];
  mealEntries: MealEntryRow[];
  expenses: ExpenseRow[];
  collections: CollectionRow[];
  settlementRecords?: SettlementRecordRow[];
  currencySymbol?: string;
}

/**
 * Core Automatic Accounting Engine for MessMate.
 *
 * Financial Rules Enforced:
 * 1. Only APPROVED expenses and APPROVED collections affect calculations.
 * 2. Meal Rate = Total Approved Meal-Eligible Expenses / Total Monthly Meals.
 *    If Total Meals === 0, Meal Rate is null ("Not Available") — never divides by zero.
 * 3. Member Meal Cost = Member Total Meals × Meal Rate (cent-reconciled).
 * 4. Shared Non-Meal Expenses are allocated separately per house policy (equal_active or proportional_meals).
 * 5. Common-fund expenses reduce Remaining Common Fund Cash and are NEVER counted as personal contributions.
 * 6. Personal out-of-pocket expenses DO count toward the paying member's credit and do NOT reduce common fund cash.
 * 7. Member Net Balance = Approved Contributions + Personal Out-of-Pocket Expenses - (Meal Cost + Shared Cost).
 *    > 0 => Will Receive, < 0 => Needs to Pay, = 0 => Settled.
 * 8. Global Double-Entry Identity:
 *    Remaining Common Fund Cash + Total Receivables (member dues) - Total Payables (member refunds) === 0.00
 *    (when all meal & shared expenses have valid allocation denominators).
 */
export function calculateMonthlyAccounting(
  input: CalculateAccountingInput
): MonthlyAccountingSummary {
  const {
    period,
    members,
    mealEntries,
    expenses,
    collections,
    settlementRecords = [],
    currencySymbol = '৳',
  } = input;

  const policy: SharedExpensePolicy = period.shared_expense_policy ?? 'equal_active';

  // Aggregate meals per member using Decimal to keep .5 increments exact
  const mealsByMember = new Map<
    string,
    { breakfast: Decimal; lunch: Decimal; dinner: Decimal; total: Decimal }
  >();
  let totalBreakfast = ZERO;
  let totalLunch = ZERO;
  let totalDinner = ZERO;

  for (const entry of mealEntries) {
    const qty = D(entry.quantity);
    if (qty.lessThanOrEqualTo(0)) continue;

    const curr = mealsByMember.get(entry.member_id) ?? {
      breakfast: ZERO,
      lunch: ZERO,
      dinner: ZERO,
      total: ZERO,
    };

    if (entry.meal_type === 'breakfast') {
      curr.breakfast = curr.breakfast.plus(qty);
      totalBreakfast = totalBreakfast.plus(qty);
    } else if (entry.meal_type === 'lunch') {
      curr.lunch = curr.lunch.plus(qty);
      totalLunch = totalLunch.plus(qty);
    } else if (entry.meal_type === 'dinner') {
      curr.dinner = curr.dinner.plus(qty);
      totalDinner = totalDinner.plus(qty);
    }
    curr.total = curr.total.plus(qty);
    mealsByMember.set(entry.member_id, curr);
  }

  const totalMeals = totalBreakfast.plus(totalLunch).plus(totalDinner);

  // Aggregate expenses (strictly APPROVED only for accounting; track pending separately)
  let totalExpenses = ZERO;
  let mealEligibleExpenses = ZERO;
  let sharedExpenses = ZERO;
  let commonFundExpenses = ZERO;
  let personalExpenses = ZERO;
  let pendingExpensesCount = 0;
  let pendingExpensesAmount = ZERO;

  const personalPaidByMember = new Map<string, Decimal>();
  const expenseParticipantIds = new Set<string>();

  for (const exp of expenses) {
    const amt = D(exp.amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (exp.status === 'pending') {
      pendingExpensesCount += 1;
      pendingExpensesAmount = pendingExpensesAmount.plus(amt);
      continue;
    }
    if (exp.status !== 'approved') continue;

    totalExpenses = totalExpenses.plus(amt);

    if (exp.is_meal_related) {
      mealEligibleExpenses = mealEligibleExpenses.plus(amt);
    } else {
      sharedExpenses = sharedExpenses.plus(amt);
    }

    if (exp.payment_source === 'common_fund') {
      // Paid directly from house common fund — NEVER credited as personal contribution!
      commonFundExpenses = commonFundExpenses.plus(amt);
    } else if (exp.payment_source === 'personal') {
      const payerId = exp.paid_by_member_id ?? exp.purchased_by_member_id;
      if (payerId) {
        personalExpenses = personalExpenses.plus(amt);
        const prev = personalPaidByMember.get(payerId) ?? ZERO;
        personalPaidByMember.set(payerId, prev.plus(amt));
        expenseParticipantIds.add(payerId);
      }
    }
  }

  // Aggregate collections (strictly APPROVED only for accounting; track pending separately)
  let totalApprovedContributions = ZERO;
  let pendingCollectionsCount = 0;
  let pendingCollectionsAmount = ZERO;

  const approvedContribByMember = new Map<string, Decimal>();
  const pendingContribByMember = new Map<string, Decimal>();
  const collectionParticipantIds = new Set<string>();

  for (const col of collections) {
    const amt = D(col.amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (col.status === 'pending') {
      pendingCollectionsCount += 1;
      pendingCollectionsAmount = pendingCollectionsAmount.plus(amt);
      const prev = pendingContribByMember.get(col.member_id) ?? ZERO;
      pendingContribByMember.set(col.member_id, prev.plus(amt));
      continue;
    }
    if (col.status !== 'approved') continue;

    totalApprovedContributions = totalApprovedContributions.plus(amt);
    const prev = approvedContribByMember.get(col.member_id) ?? ZERO;
    approvedContribByMember.set(col.member_id, prev.plus(amt));
    collectionParticipantIds.add(col.member_id);
  }

  const settlementByMember = new Map<string, SettlementRecordRow>();
  for (const sr of settlementRecords) {
    settlementByMember.set(sr.member_id, sr);
  }

  // Determine participating members for this period:
  // All active members + any inactive member who has transactions in this period
  const participatingMembers = members.filter((m) => {
    if (m.status === 'active') return true;
    const hasMeals = (mealsByMember.get(m.id)?.total ?? ZERO).greaterThan(0);
    return (
      hasMeals ||
      expenseParticipantIds.has(m.id) ||
      collectionParticipantIds.has(m.id) ||
      settlementByMember.has(m.id)
    );
  });

  const activeMembers = members.filter((m) => m.status === 'active');

  // A. Monthly Meal Rate
  const mealRateDec = totalMeals.greaterThan(0)
    ? mealEligibleExpenses.dividedBy(totalMeals)
    : null;

  const mealRateExact = mealRateDec ? mealRateDec.toFixed(4) : null;
  const mealRateDisplay = mealRateDec
    ? `${currencySymbol} ${mealRateDec.toFixed(2)}`
    : 'Not Available';
  const unallocatedMealExpenses =
    totalMeals.equals(0) && mealEligibleExpenses.greaterThan(0)
      ? mealEligibleExpenses
      : ZERO;

  // B. Member Meal Cost Allocation (exact cent apportionment when totalMeals > 0)
  const mealWeights = participatingMembers.map((m) => ({
    id: m.id,
    weight: mealsByMember.get(m.id)?.total ?? ZERO,
  }));
  const mealCostMap =
    totalMeals.greaterThan(0)
      ? allocateAmountByWeights(mealEligibleExpenses, mealWeights)
      : new Map<string, Decimal>();

  // C. Shared Non-Meal Expense Allocation according to policy
  const sharedEligibleMembers =
    activeMembers.length > 0 ? activeMembers : participatingMembers;

  let sharedWeights: Array<{ id: string; weight: Decimal }>;
  if (policy === 'proportional_meals' && totalMeals.greaterThan(0)) {
    sharedWeights = participatingMembers.map((m) => ({
      id: m.id,
      weight: mealsByMember.get(m.id)?.total ?? ZERO,
    }));
  } else {
    sharedWeights = sharedEligibleMembers.map((m) => ({
      id: m.id,
      weight: new Money(1),
    }));
  }

  const sharedCostMap = allocateAmountByWeights(sharedExpenses, sharedWeights);

  // D. Per-member Financial Balance & Settlement Summary
  let totalAllocatedMemberCosts = ZERO;
  let totalReceivables = ZERO; // sum of |netBalance| for members who owe money (< 0)
  let totalPayables = ZERO; // sum of netBalance for members who will receive money (> 0)

  const memberRows: MemberAccountingRow[] = participatingMembers
    .map((m) => {
      const mMeals = mealsByMember.get(m.id) ?? {
        breakfast: ZERO,
        lunch: ZERO,
        dinner: ZERO,
        total: ZERO,
      };
      const mealCost = mealCostMap.get(m.id) ?? ZERO;
      const sharedCost = sharedCostMap.get(m.id) ?? ZERO;
      const totalAllocatedCost = mealCost.plus(sharedCost).toDecimalPlaces(2);
      const approvedContributions = (
        approvedContribByMember.get(m.id) ?? ZERO
      ).toDecimalPlaces(2);
      const pendingContributions = (
        pendingContribByMember.get(m.id) ?? ZERO
      ).toDecimalPlaces(2);
      const personalPaid = (
        personalPaidByMember.get(m.id) ?? ZERO
      ).toDecimalPlaces(2);

      // Net Balance = Approved Contributions + Personal Out-of-Pocket Expenses - Total Allocated Costs
      const netBalance = approvedContributions
        .plus(personalPaid)
        .minus(totalAllocatedCost)
        .toDecimalPlaces(2);

      totalAllocatedMemberCosts = totalAllocatedMemberCosts.plus(totalAllocatedCost);

      let settlementStatus: SettlementStatus = 'settled';
      let amountToPay = ZERO;
      let amountToReceive = ZERO;

      if (netBalance.greaterThan(0)) {
        settlementStatus = 'to_receive';
        amountToReceive = netBalance;
        totalPayables = totalPayables.plus(netBalance);
      } else if (netBalance.lessThan(0)) {
        settlementStatus = 'to_pay';
        amountToPay = netBalance.abs();
        totalReceivables = totalReceivables.plus(amountToPay);
      }

      const sr = settlementByMember.get(m.id);

      return {
        memberId: m.id,
        memberName: m.display_name,
        memberStatus: m.status,
        memberRole: m.role,
        breakfastMeals: mMeals.breakfast.toNumber(),
        lunchMeals: mMeals.lunch.toNumber(),
        dinnerMeals: mMeals.dinner.toNumber(),
        totalMeals: mMeals.total.toNumber(),
        mealCost: mealCost.toFixed(2),
        mealCostNumber: mealCost.toNumber(),
        sharedCost: sharedCost.toFixed(2),
        sharedCostNumber: sharedCost.toNumber(),
        totalAllocatedCost: totalAllocatedCost.toFixed(2),
        totalAllocatedCostNumber: totalAllocatedCost.toNumber(),
        approvedContributions: approvedContributions.toFixed(2),
        approvedContributionsNumber: approvedContributions.toNumber(),
        pendingContributions: pendingContributions.toFixed(2),
        pendingContributionsNumber: pendingContributions.toNumber(),
        personalExpensesPaid: personalPaid.toFixed(2),
        personalExpensesPaidNumber: personalPaid.toNumber(),
        netBalance: netBalance.toFixed(2),
        netBalanceNumber: netBalance.toNumber(),
        settlementStatus,
        amountToPay: amountToPay.toFixed(2),
        amountToPayNumber: amountToPay.toNumber(),
        amountToReceive: amountToReceive.toFixed(2),
        amountToReceiveNumber: amountToReceive.toNumber(),
        isPaidSettled: sr?.is_paid_settled ?? false,
        settledAt: sr?.settled_at ?? null,
      };
    })
    .sort((a, b) => a.memberName.localeCompare(b.memberName));

  // Remaining Common Fund Cash = Total Approved Collections - Expenses Paid From Common Fund
  const remainingCommonFundBalance = totalApprovedContributions
    .minus(commonFundExpenses)
    .toDecimalPlaces(2);

  // Double-entry settlement verification:
  // Remaining Common Fund Cash + Total Receivables (from owing members) + Unallocated Meal Expenses - Total Payables (to receiving members) === 0.00
  const expectedNetCashDelta = remainingCommonFundBalance
    .plus(totalReceivables)
    .plus(unallocatedMealExpenses)
    .minus(totalPayables)
    .toDecimalPlaces(2);

  const isLedgerBalanced =
    expectedNetCashDelta.equals(0) && unallocatedMealExpenses.equals(0);

  return {
    periodId: period.id,
    periodLabel: period.label,
    policy,
    activeMemberCount: activeMembers.length,
    participatingMemberCount: participatingMembers.length,
    totalMeals: totalMeals.toNumber(),
    totalBreakfastMeals: totalBreakfast.toNumber(),
    totalLunchMeals: totalLunch.toNumber(),
    totalDinnerMeals: totalDinner.toNumber(),
    totalExpenses: totalExpenses.toFixed(2),
    totalExpensesNumber: totalExpenses.toNumber(),
    mealEligibleExpenses: mealEligibleExpenses.toFixed(2),
    mealEligibleExpensesNumber: mealEligibleExpenses.toNumber(),
    sharedExpenses: sharedExpenses.toFixed(2),
    sharedExpensesNumber: sharedExpenses.toNumber(),
    commonFundExpenses: commonFundExpenses.toFixed(2),
    commonFundExpensesNumber: commonFundExpenses.toNumber(),
    personalExpenses: personalExpenses.toFixed(2),
    personalExpensesNumber: personalExpenses.toNumber(),
    pendingExpensesCount,
    pendingExpensesAmount: pendingExpensesAmount.toFixed(2),
    mealRateExact,
    mealRateDisplay,
    mealRateNumber: mealRateDec ? mealRateDec.toDecimalPlaces(4).toNumber() : null,
    unallocatedMealExpenses: unallocatedMealExpenses.toFixed(2),
    totalApprovedContributions: totalApprovedContributions.toFixed(2),
    totalApprovedContributionsNumber: totalApprovedContributions.toNumber(),
    pendingCollectionsCount,
    pendingCollectionsAmount: pendingCollectionsAmount.toFixed(2),
    totalAllocatedMemberCosts: totalAllocatedMemberCosts.toFixed(2),
    totalAllocatedMemberCostsNumber: totalAllocatedMemberCosts.toNumber(),
    remainingCommonFundBalance: remainingCommonFundBalance.toFixed(2),
    remainingCommonFundBalanceNumber: remainingCommonFundBalance.toNumber(),
    totalReceivables: totalReceivables.toFixed(2),
    totalReceivablesNumber: totalReceivables.toNumber(),
    totalPayables: totalPayables.toFixed(2),
    totalPayablesNumber: totalPayables.toNumber(),
    ledgerDiscrepancy: expectedNetCashDelta.toFixed(2),
    isLedgerBalanced,
    members: memberRows,
  };
}

export function buildCategoryExpenseSummary(
  expenses: ExpenseRow[],
  categories: ExpenseCategoryRow[]
): CategoryExpenseSummary[] {
  const catMap = new Map<string, ExpenseCategoryRow>();
  for (const c of categories) catMap.set(c.id, c);

  const totals = new Map<string, { amount: Decimal; count: number }>();
  let grandTotal = ZERO;

  for (const exp of expenses) {
    if (exp.status !== 'approved') continue;
    const amt = D(exp.amount);
    grandTotal = grandTotal.plus(amt);
    const curr = totals.get(exp.category_id) ?? { amount: ZERO, count: 0 };
    curr.amount = curr.amount.plus(amt);
    curr.count += 1;
    totals.set(exp.category_id, curr);
  }

  return Array.from(totals.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      const pct = grandTotal.greaterThan(0)
        ? data.amount.dividedBy(grandTotal).times(100).toDecimalPlaces(1).toNumber()
        : 0;
      return {
        categoryId,
        categoryName: cat?.name ?? 'Other',
        color: cat?.color ?? '#64748b',
        isMealRelated: cat?.is_meal_related ?? true,
        totalAmount: data.amount.toDecimalPlaces(2).toNumber(),
        formattedAmount: data.amount.toFixed(2),
        count: data.count,
        percentage: pct,
      };
    })
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function buildGroceryContributors(
  expenses: ExpenseRow[],
  members: HouseMemberRow[]
): GroceryContributorSummary[] {
  const memberNameMap = new Map(members.map((m) => [m.id, m.display_name]));
  const stats = new Map<
    string,
    { personal: Decimal; commonFund: Decimal; trips: number }
  >();

  for (const exp of expenses) {
    if (exp.status !== 'approved') continue;
    const amt = D(exp.amount);

    // Track shopping trips by purchaser
    const purchaser = stats.get(exp.purchased_by_member_id) ?? {
      personal: ZERO,
      commonFund: ZERO,
      trips: 0,
    };
    purchaser.trips += 1;
    if (exp.payment_source === 'common_fund') {
      purchaser.commonFund = purchaser.commonFund.plus(amt);
    }
    stats.set(exp.purchased_by_member_id, purchaser);

    // Track personal out-of-pocket by payer
    if (exp.payment_source === 'personal' && exp.paid_by_member_id) {
      const payer = stats.get(exp.paid_by_member_id) ?? {
        personal: ZERO,
        commonFund: ZERO,
        trips: 0,
      };
      payer.personal = payer.personal.plus(amt);
      stats.set(exp.paid_by_member_id, payer);
    }
  }

  return Array.from(stats.entries())
    .map(([memberId, s]) => ({
      memberId,
      memberName: memberNameMap.get(memberId) ?? 'Unknown',
      personalSpent: s.personal.toDecimalPlaces(2).toNumber(),
      commonFundPurchased: s.commonFund.toDecimalPlaces(2).toNumber(),
      totalPurchased: s.personal.plus(s.commonFund).toDecimalPlaces(2).toNumber(),
      tripCount: s.trips,
    }))
    .sort((a, b) => b.personalSpent - a.personalSpent || b.totalPurchased - a.totalPurchased);
}

export interface DailyExpensePoint {
  date: string;
  label: string;
  mealExpense: number;
  sharedExpense: number;
  total: number;
}

export function buildDailyExpenseSeries(expenses: ExpenseRow[]): DailyExpensePoint[] {
  const map = new Map<string, { meal: Decimal; shared: Decimal }>();
  for (const exp of expenses) {
    if (exp.status !== 'approved') continue;
    const curr = map.get(exp.purchase_date) ?? { meal: ZERO, shared: ZERO };
    const amt = D(exp.amount);
    if (exp.is_meal_related) {
      curr.meal = curr.meal.plus(amt);
    } else {
      curr.shared = curr.shared.plus(amt);
    }
    map.set(exp.purchase_date, curr);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      label: date.slice(8, 10) + '/' + date.slice(5, 7),
      mealExpense: val.meal.toDecimalPlaces(2).toNumber(),
      sharedExpense: val.shared.toDecimalPlaces(2).toNumber(),
      total: val.meal.plus(val.shared).toDecimalPlaces(2).toNumber(),
    }));
}

export interface DailyMealPoint {
  date: string;
  label: string;
  breakfast: number;
  lunch: number;
  dinner: number;
  total: number;
}

export function buildDailyMealSeries(mealEntries: MealEntryRow[]): DailyMealPoint[] {
  const map = new Map<string, { b: Decimal; l: Decimal; d: Decimal }>();
  for (const entry of mealEntries) {
    const qty = D(entry.quantity);
    if (qty.lessThanOrEqualTo(0)) continue;
    const curr = map.get(entry.meal_date) ?? { b: ZERO, l: ZERO, d: ZERO };
    if (entry.meal_type === 'breakfast') curr.b = curr.b.plus(qty);
    else if (entry.meal_type === 'lunch') curr.l = curr.l.plus(qty);
    else if (entry.meal_type === 'dinner') curr.d = curr.d.plus(qty);
    map.set(entry.meal_date, curr);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      label: date.slice(8, 10) + '/' + date.slice(5, 7),
      breakfast: v.b.toNumber(),
      lunch: v.l.toNumber(),
      dinner: v.d.toNumber(),
      total: v.b.plus(v.l).plus(v.d).toNumber(),
    }));
}
