import Decimal from 'decimal.js';
import {
  allocateAmountByWeights,
  buildCategoryExpenseSummary,
  buildDailyExpenseSeries,
  buildDailyMealSeries,
  buildGroceryContributors,
  calculateMonthlyAccounting,
} from '@/lib/calculations/accounting-engine';
import type { HouseMemberRow, MonthlyPeriodRow } from '@/types/member.types';
import type { ExpenseCategoryRow, ExpenseRow } from '@/types/expense.types';
import type { CollectionRow } from '@/types/collection.types';
import type { MealEntryRow } from '@/types/meal.types';

const HOUSE_ID = '00000000-0000-4000-8000-000000000001';
const PERIOD_ID = '00000000-0000-4000-8000-000000000010';
const CAT_MEAL = '00000000-0000-4000-8000-000000000101';
const CAT_UTIL = '00000000-0000-4000-8000-000000000102';

function makeMember(
  id: string,
  displayName: string,
  overrides?: Partial<HouseMemberRow>
): HouseMemberRow {
  return {
    id,
    house_id: HOUSE_ID,
    user_id: null,
    display_name: displayName,
    email: null,
    phone: null,
    room_number: null,
    role: 'member',
    status: 'active',
    joined_at: '2026-01-01',
    deactivated_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeExpense(overrides: Partial<ExpenseRow> & { id: string; amount: string }): ExpenseRow {
  return {
    house_id: HOUSE_ID,
    period_id: PERIOD_ID,
    category_id: CAT_MEAL,
    title: 'Bazar',
    description: null,
    purchase_date: '2026-12-01',
    purchased_by_member_id: 'm1',
    payment_source: 'common_fund',
    paid_by_member_id: null,
    payment_method: 'cash',
    is_meal_related: true,
    receipt_url: null,
    status: 'approved',
    submitted_by: 'u1',
    approved_by: 'u1',
    approved_at: '2026-12-01T00:00:00Z',
    rejection_reason: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeCollection(
  overrides: Partial<CollectionRow> & { id: string; member_id: string; amount: string }
): CollectionRow {
  return {
    house_id: HOUSE_ID,
    period_id: PERIOD_ID,
    collection_date: '2026-12-01',
    payment_method: 'cash',
    transaction_ref: null,
    note: null,
    receipt_url: null,
    status: 'approved',
    recorded_by: 'u1',
    approved_by: 'u1',
    approved_at: '2026-12-01T00:00:00Z',
    rejection_reason: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeMeal(
  overrides: Partial<MealEntryRow> & {
    id: string;
    member_id: string;
    meal_date: string;
    meal_type: 'breakfast' | 'lunch' | 'dinner';
    quantity: number;
  }
): MealEntryRow {
  return {
    house_id: HOUSE_ID,
    period_id: PERIOD_ID,
    note: null,
    created_by: 'u1',
    updated_by: 'u1',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

const periodEqual: Pick<MonthlyPeriodRow, 'id' | 'label' | 'shared_expense_policy'> = {
  id: PERIOD_ID,
  label: 'December 2026',
  shared_expense_policy: 'equal_active',
};

describe('Accounting Engine (Decimal.js)', () => {
  const members = [
    makeMember('m1', 'Arif', { role: 'admin' }),
    makeMember('m2', 'Babul'),
    makeMember('m3', 'Choton'),
  ];

  test('allocateAmountByWeights reconciles indivisible totals to the exact cent', () => {
    const allocated = allocateAmountByWeights(new Decimal('100.00'), [
      { id: 'm1', weight: new Decimal(1) },
      { id: 'm2', weight: new Decimal(1) },
      { id: 'm3', weight: new Decimal(1) },
    ]);

    expect(allocated.get('m1')?.toFixed(2)).toBe('33.34');
    expect(allocated.get('m2')?.toFixed(2)).toBe('33.33');
    expect(allocated.get('m3')?.toFixed(2)).toBe('33.33');

    const sum = Array.from(allocated.values()).reduce((a, b) => a.plus(b), new Decimal(0));
    expect(sum.toFixed(2)).toBe('100.00');
  });

  test('returns "Not Available" meal rate without dividing by zero when totalMeals === 0', () => {
    const res = calculateMonthlyAccounting({
      period: periodEqual,
      members,
      mealEntries: [],
      expenses: [
        makeExpense({ id: 'e1', amount: '900.00', is_meal_related: true }),
        makeExpense({
          id: 'e2',
          category_id: CAT_UTIL,
          amount: '300.00',
          is_meal_related: false,
        }),
      ],
      collections: [makeCollection({ id: 'c1', member_id: 'm1', amount: '1500.00' })],
      currencySymbol: '৳',
    });

    expect(res.totalMeals).toBe(0);
    expect(res.mealRateExact).toBeNull();
    expect(res.mealRateDisplay).toBe('Not Available');
    expect(res.unallocatedMealExpenses).toBe('900.00');
    expect(res.ledgerDiscrepancy).toBe('0.00');
    expect(res.isLedgerBalanced).toBe(false);
    // Shared utilities still split equally (300 / 3 = 100 each)
    expect(res.members.find((m) => m.memberId === 'm2')?.sharedCost).toBe('100.00');
  });

  test('separates Common Fund purchases from Personal out-of-pocket credit', () => {
    const res = calculateMonthlyAccounting({
      period: periodEqual,
      members,
      mealEntries: [
        makeMeal({ id: 'ml1', member_id: 'm1', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 2 }),
        makeMeal({ id: 'ml2', member_id: 'm2', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 2 }),
        makeMeal({ id: 'ml3', member_id: 'm3', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 2 }),
      ],
      expenses: [
        makeExpense({
          id: 'e1',
          amount: '600.00',
          purchased_by_member_id: 'm1',
          payment_source: 'common_fund',
          paid_by_member_id: null,
        }),
        makeExpense({
          id: 'e2',
          amount: '300.00',
          purchased_by_member_id: 'm2',
          payment_source: 'personal',
          paid_by_member_id: 'm2',
        }),
      ],
      collections: [
        makeCollection({ id: 'c1', member_id: 'm1', amount: '500.00' }),
        makeCollection({ id: 'c2', member_id: 'm2', amount: '500.00' }),
        makeCollection({ id: 'c3', member_id: 'm3', amount: '500.00' }),
      ],
      currencySymbol: '৳',
    });

    const m1 = res.members.find((m) => m.memberId === 'm1')!;
    const m2 = res.members.find((m) => m.memberId === 'm2')!;

    // Total meal bazar = 900 across 6 meals => 150/meal => 300 each
    expect(res.mealRateDisplay).toBe('৳ 150.00');
    expect(m1.personalExpensesPaid).toBe('0.00');
    expect(m1.netBalance).toBe('200.00'); // 500 deposit - 300 meal
    expect(m2.personalExpensesPaid).toBe('300.00');
    expect(m2.netBalance).toBe('500.00'); // 500 deposit + 300 personal - 300 meal
    expect(res.remainingCommonFundBalance).toBe('900.00'); // 1500 - 600
    expect(res.ledgerDiscrepancy).toBe('0.00');
    expect(res.isLedgerBalanced).toBe(true);
  });

  test('falls back to purchased_by_member_id when personal expense has null paid_by_member_id', () => {
    const res = calculateMonthlyAccounting({
      period: periodEqual,
      members,
      mealEntries: [
        makeMeal({ id: 'ml1', member_id: 'm1', meal_date: '2026-12-01', meal_type: 'dinner', quantity: 1 }),
        makeMeal({ id: 'ml2', member_id: 'm2', meal_date: '2026-12-01', meal_type: 'dinner', quantity: 1 }),
      ],
      expenses: [
        makeExpense({
          id: 'e1',
          amount: '200.00',
          purchased_by_member_id: 'm1',
          payment_source: 'personal',
          paid_by_member_id: null,
        }),
      ],
      collections: [],
    });

    expect(res.personalExpenses).toBe('200.00');
    expect(res.members.find((m) => m.memberId === 'm1')?.personalExpensesPaid).toBe('200.00');
    expect(res.ledgerDiscrepancy).toBe('0.00');
    expect(res.isLedgerBalanced).toBe(true);
  });

  test('supports proportional_meals shared utility policy and ignores pending/rejected records', () => {
    const res = calculateMonthlyAccounting({
      period: { ...periodEqual, shared_expense_policy: 'proportional_meals' },
      members,
      mealEntries: [
        makeMeal({ id: 'ml1', member_id: 'm1', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 1.5 }),
        makeMeal({ id: 'ml2', member_id: 'm2', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 0.5 }),
      ],
      expenses: [
        makeExpense({ id: 'e1', amount: '100.00', is_meal_related: false, category_id: CAT_UTIL }),
        makeExpense({ id: 'e2', amount: '999.00', status: 'pending' }),
        makeExpense({ id: 'e3', amount: '888.00', status: 'rejected' }),
      ],
      collections: [
        makeCollection({ id: 'c1', member_id: 'm1', amount: '100.00', status: 'approved' }),
        makeCollection({ id: 'c2', member_id: 'm2', amount: '500.00', status: 'pending' }),
        makeCollection({ id: 'c3', member_id: 'm3', amount: '500.00', status: 'rejected' }),
      ],
    });

    expect(res.totalExpenses).toBe('100.00');
    expect(res.pendingExpensesCount).toBe(1);
    expect(res.pendingExpensesAmount).toBe('999.00');
    expect(res.pendingCollectionsCount).toBe(1);
    expect(res.pendingCollectionsAmount).toBe('500.00');
    // 1.5 / 2.0 = 75% => 75.00 for m1, 25.00 for m2, 0.00 for m3
    expect(res.members.find((m) => m.memberId === 'm1')?.sharedCost).toBe('75.00');
    expect(res.members.find((m) => m.memberId === 'm2')?.sharedCost).toBe('25.00');
    expect(res.members.find((m) => m.memberId === 'm3')?.sharedCost).toBe('0.00');
    expect(res.isLedgerBalanced).toBe(true);
  });

  test('safely ignores NaN or malformed numeric amounts without poisoning the ledger', () => {
    const res = calculateMonthlyAccounting({
      period: periodEqual,
      members,
      mealEntries: [
        makeMeal({ id: 'ml1', member_id: 'm1', meal_date: '2026-12-01', meal_type: 'lunch', quantity: Number.NaN }),
        makeMeal({ id: 'ml2', member_id: 'm2', meal_date: '2026-12-01', meal_type: 'lunch', quantity: 2 }),
      ],
      expenses: [
        makeExpense({ id: 'e1', amount: 'not-a-number' }),
        makeExpense({ id: 'e2', amount: '100.00' }),
      ],
      collections: [makeCollection({ id: 'c1', member_id: 'm2', amount: '100.00' })],
    });

    expect(res.totalMeals).toBe(2);
    expect(res.totalExpenses).toBe('100.00');
    expect(res.isLedgerBalanced).toBe(true);
  });

  test('builds category summary, grocery contributors, and daily series accurately', () => {
    const categories: ExpenseCategoryRow[] = [
      {
        id: CAT_MEAL,
        house_id: HOUSE_ID,
        name: 'Fish & Meat',
        slug: 'fish_meat',
        is_meal_related: true,
        color: '#2563eb',
        is_system: true,
        sort_order: 1,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: CAT_UTIL,
        house_id: HOUSE_ID,
        name: 'Electricity',
        slug: 'electricity',
        is_meal_related: false,
        color: '#f59e0b',
        is_system: true,
        sort_order: 2,
        created_at: '2026-01-01T00:00:00Z',
      },
    ];

    const expenses = [
      makeExpense({ id: 'e1', amount: '400.00', category_id: CAT_MEAL, purchase_date: '2026-12-02', purchased_by_member_id: 'm1', payment_source: 'personal', paid_by_member_id: 'm1' }),
      makeExpense({ id: 'e2', amount: '100.00', category_id: CAT_UTIL, is_meal_related: false, purchase_date: '2026-12-01', purchased_by_member_id: 'm2', payment_source: 'common_fund' }),
    ];

    const catSum = buildCategoryExpenseSummary(expenses, categories);
    expect(catSum).toHaveLength(2);
    expect(catSum[0].categoryName).toBe('Fish & Meat');
    expect(catSum[0].percentage).toBe(80);

    const contribs = buildGroceryContributors(expenses, members);
    expect(contribs[0].memberId).toBe('m1');
    expect(contribs[0].personalSpent).toBe(400);

    const dailyExp = buildDailyExpenseSeries(expenses);
    expect(dailyExp.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02']);

    const dailyMeals = buildDailyMealSeries([
      makeMeal({ id: 'ml1', member_id: 'm1', meal_date: '2026-12-02', meal_type: 'breakfast', quantity: 0.5 }),
      makeMeal({ id: 'ml2', member_id: 'm2', meal_date: '2026-12-02', meal_type: 'lunch', quantity: 1 }),
    ]);
    expect(dailyMeals).toHaveLength(1);
    expect(dailyMeals[0].total).toBe(1.5);
  });
});
