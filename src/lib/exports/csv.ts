import type {
  MemberAccountingRow,
  MonthlyAccountingSummary,
} from '@/types/accounting.types';
import type { CollectionWithRelations } from '@/types/collection.types';
import type { ExpenseWithRelations } from '@/types/expense.types';
import type { MealEntryWithMember } from '@/types/meal.types';
import type {
  HouseMemberRow,
  HouseRow,
  MonthlyPeriodRow,
} from '@/types/member.types';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';
import { toDecimal } from '@/lib/currency';

function sanitizeFormulaCell(str: string): string {
  // Neutralize Excel/Google Sheets CSV Formula Injection (DDE), including leading whitespace,
  // while preserving pure negative numbers like -125.50
  const trimmed = str.trimStart();
  if (/^[=+@\t\r]/.test(str) || /^[=+@]/.test(trimmed)) {
    return `'${str}`;
  }
  if (trimmed.startsWith('-') && !/^-\d+(\.\d+)?$/.test(trimmed)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(
  value: string | number | boolean | null | undefined
): string {
  if (value === null || value === undefined) return '';
  const safeStr = sanitizeFormulaCell(String(value));
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function buildCsvString(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM ensures Excel opens currency symbols (৳, RM, ₹, etc.) properly
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export interface MemberDailyMealSummary {
  date: string;
  breakfast: number;
  lunch: number;
  dinner: number;
  total: number;
  note: string;
}

export function groupMemberDailyMeals(
  meals: MealEntryWithMember[],
  memberId: string
): MemberDailyMealSummary[] {
  const byDate = new Map<string, MemberDailyMealSummary>();
  for (const m of meals) {
    if (m.member_id !== memberId) continue;
    const qty = Number(m.quantity);
    if (qty <= 0) continue;
    const existing = byDate.get(m.meal_date) ?? {
      date: m.meal_date,
      breakfast: 0,
      lunch: 0,
      dinner: 0,
      total: 0,
      note: '',
    };
    if (m.meal_type === 'breakfast') existing.breakfast = Number((existing.breakfast + qty).toFixed(1));
    if (m.meal_type === 'lunch') existing.lunch = Number((existing.lunch + qty).toFixed(1));
    if (m.meal_type === 'dinner') existing.dinner = Number((existing.dinner + qty).toFixed(1));
    existing.total = Number(
      (existing.breakfast + existing.lunch + existing.dinner).toFixed(1)
    );
    if (m.note) {
      const trimmedNote = m.note.trim();
      if (trimmedNote) {
        const parts = existing.note ? existing.note.split('; ') : [];
        if (!parts.includes(trimmedNote)) {
          parts.push(trimmedNote);
          existing.note = parts.join('; ');
        }
      }
    }
    byDate.set(m.meal_date, existing);
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export interface MemberStatementPayload {
  house: HouseRow;
  period: MonthlyPeriodRow;
  accounting: MonthlyAccountingSummary;
  memberAccounting: MemberAccountingRow;
  memberProfile?: HouseMemberRow;
  meals: MealEntryWithMember[];
  expenses: ExpenseWithRelations[];
  collections: CollectionWithRelations[];
}

/**
 * Generates an A-Z individual member monthly statement CSV containing:
 * 1. Financial Summary & Settlement Verdict
 * 2. Daily Meal Breakdown (Breakfast, Lunch, Dinner)
 * 3. Shared House Utility / Non-Meal Bills
 * 4. Member Money Deposits / Collections
 * 5. Member Bazar & Grocery Purchases (Personal vs Common Fund)
 */
export function buildMemberStatementCsv(payload: MemberStatementPayload): string {
  const {
    house,
    period,
    accounting,
    memberAccounting,
    memberProfile,
    meals,
    expenses,
    collections,
  } = payload;

  const dailyMeals = groupMemberDailyMeals(meals, memberAccounting.memberId);
  const memberCollections = collections
    .filter((c) => c.member_id === memberAccounting.memberId)
    .sort((a, b) => a.collection_date.localeCompare(b.collection_date));
  const memberExpenses = expenses
    .filter(
      (e) =>
        e.purchased_by_member_id === memberAccounting.memberId ||
        e.paid_by_member_id === memberAccounting.memberId
    )
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));
  const sharedBills = expenses
    .filter((e) => e.status === 'approved' && !e.is_meal_related)
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));

  const totalCredits = toDecimal(memberAccounting.approvedContributions)
    .plus(toDecimal(memberAccounting.personalExpensesPaid))
    .toFixed(2);

  const verdict =
    memberAccounting.settlementStatus === 'to_receive'
      ? `Will Receive (${house.currency_code} ${memberAccounting.amountToReceive})`
      : memberAccounting.settlementStatus === 'to_pay'
        ? `Need to Pay (${house.currency_code} ${memberAccounting.amountToPay})`
        : 'Settled (0.00)';

  const rows: Array<Array<string | number | boolean | null | undefined>> = [
    ['MessMate - Individual Member A-Z Monthly Statement'],
    ['House', house.name, 'Month', period.label, 'Period Status', period.status.toUpperCase()],
    [
      'Member',
      memberAccounting.memberName,
      'Room',
      memberProfile?.room_number || '-',
      'Email',
      memberProfile?.email || '-',
    ],
    ['Currency', `${house.currency_code} (${house.currency_symbol})`, 'Shared Utility Policy', accounting.policy === 'equal_active' ? 'Equal Split (Active Members)' : 'Proportional to Meals'],
    [],
    ['[1. FINANCIAL SUMMARY & SETTLEMENT]'],
    ['Metric', 'Value', 'Notes'],
    ['House Meal Rate', accounting.mealRateExact ? `${house.currency_code} ${accounting.mealRateExact}` : 'Not Available', `Total Meal Bazar ${accounting.mealEligibleExpenses} / ${accounting.totalMeals} house meals`],
    ['Member Breakfast Meals', memberAccounting.breakfastMeals, ''],
    ['Member Lunch Meals', memberAccounting.lunchMeals, ''],
    ['Member Dinner Meals', memberAccounting.dinnerMeals, ''],
    ['Member Total Meals', memberAccounting.totalMeals, ''],
    ['Meal Cost', memberAccounting.mealCost, 'Total Meals x Meal Rate (cent-reconciled)'],
    ['Shared Utility / Other Allocated Cost', memberAccounting.sharedCost, `House total shared utilities: ${accounting.sharedExpenses}`],
    ['Total Allocated Cost (A)', memberAccounting.totalAllocatedCost, 'Meal Cost + Shared Cost'],
    ['Approved Money Deposits', memberAccounting.approvedContributions, memberAccounting.pendingContributionsNumber > 0 ? `Pending deposits (not yet counted): ${memberAccounting.pendingContributions}` : 'All deposits confirmed'],
    ['Personal Out-of-Pocket Bazar Paid', memberAccounting.personalExpensesPaid, 'Common-fund purchases are excluded from personal credit'],
    ['Total Member Credits (B)', totalCredits, 'Approved Deposits + Personal Bazar Paid'],
    ['Final Net Balance (B - A)', memberAccounting.netBalance, verdict],
    ['Settlement Paid Status', memberAccounting.isPaidSettled ? 'Marked Settled' : 'Open / Pending', memberAccounting.settledAt || ''],
    [],
    ['[2. DAILY MEAL LOG (A-Z)]'],
    ['Date', 'Breakfast', 'Lunch', 'Dinner', 'Day Total', 'Note'],
    ...(dailyMeals.length > 0
      ? dailyMeals.map((d) => [d.date, d.breakfast, d.lunch, d.dinner, d.total, d.note])
      : [['No meal entries recorded for this member in this month']]),
    [],
    ['[3. SHARED UTILITY & NON-MEAL BILLS (HOUSE-WIDE)]'],
    ['Date', 'Bill Title', 'Category', 'Purchased By', 'Payment Source', 'Full House Amount'],
    ...(sharedBills.length > 0
      ? sharedBills.map((e) => [
          e.purchase_date,
          e.title,
          e.category_name,
          e.purchased_by_name,
          e.payment_source === 'common_fund'
            ? 'Common Fund'
            : `Personal (${e.paid_by_name ?? e.purchased_by_name})`,
          e.amount,
        ])
      : [['No shared non-meal bills in this month']]),
    [],
    ['[4. MEMBER MONEY DEPOSITS / COLLECTIONS]'],
    ['Date', 'Payment Method', 'Transaction Ref', 'Note', 'Status', 'Amount'],
    ...(memberCollections.length > 0
      ? memberCollections.map((c) => [
          c.collection_date,
          PAYMENT_METHOD_LABELS[c.payment_method],
          c.transaction_ref || '',
          c.note || '',
          c.status.toUpperCase(),
          c.amount,
        ])
      : [['No deposits recorded for this member in this month']]),
    [],
    ['[5. MEMBER BAZAR & GROCERY PURCHASES]'],
    ['Date', 'Title', 'Category', 'Meal Eligible', 'Purchased By', 'Payment Source', 'Paid By', 'Method', 'Status', 'Amount'],
    ...(memberExpenses.length > 0
      ? memberExpenses.map((e) => [
          e.purchase_date,
          e.title,
          e.category_name,
          e.is_meal_related ? 'Yes' : 'No',
          e.purchased_by_name,
          e.payment_source === 'personal' ? 'Personal (Credited)' : 'Common Fund (House Cash)',
          e.paid_by_name ?? 'Common Fund',
          PAYMENT_METHOD_LABELS[e.payment_method],
          e.status.toUpperCase(),
          e.amount,
        ])
      : [['No bazar or grocery purchases recorded by this member in this month']]),
  ];

  const lines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
