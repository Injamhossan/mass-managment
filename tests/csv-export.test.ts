import {
  buildCsvString,
  buildMemberStatementCsv,
  groupMemberDailyMeals,
} from '@/lib/exports/csv';
import { calculateMonthlyAccounting } from '@/lib/calculations/accounting-engine';
import type { HouseMemberRow, HouseRow, MonthlyPeriodRow } from '@/types/member.types';
import type { MealEntryWithMember } from '@/types/meal.types';
import type { ExpenseWithRelations } from '@/types/expense.types';
import type { CollectionWithRelations } from '@/types/collection.types';

describe('CSV Export & Formula-Injection Security', () => {
  test('neutralizes spreadsheet formula payloads including leading whitespace while keeping negative numbers', () => {
    const csv = buildCsvString(
      ['Formula', 'SpaceFormula', 'NegFormula', 'ValidNegative', 'Quoted'],
      [['=CMD()', '  =SUM(A1:A2)', '-1+1', -125.5, 'Hello, "World"']]
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const [, dataRow] = csv.slice(1).split('\r\n');
    expect(dataRow).toBe(`'=CMD(),'  =SUM(A1:A2),'-1+1,-125.5,"Hello, ""World"""`);
  });

  test('groupMemberDailyMeals aggregates meals per day and preserves distinct notes', () => {
    const meals: MealEntryWithMember[] = [
      {
        id: '1',
        house_id: 'h1',
        period_id: 'p1',
        member_id: 'm1',
        member_name: 'Arif',
        meal_date: '2026-12-02',
        meal_type: 'breakfast',
        quantity: 0.5,
        note: 'Guest',
        created_by: 'u1',
        updated_by: 'u1',
        created_at: '',
        updated_at: '',
      },
      {
        id: '2',
        house_id: 'h1',
        period_id: 'p1',
        member_id: 'm1',
        member_name: 'Arif',
        meal_date: '2026-12-02',
        meal_type: 'dinner',
        quantity: 1.5,
        note: 'Extra fish',
        created_by: 'u1',
        updated_by: 'u1',
        created_at: '',
        updated_at: '',
      },
      {
        id: '3',
        house_id: 'h1',
        period_id: 'p1',
        member_id: 'm1',
        member_name: 'Arif',
        meal_date: '2026-12-01',
        meal_type: 'lunch',
        quantity: 0,
        note: 'Skipped',
        created_by: 'u1',
        updated_by: 'u1',
        created_at: '',
        updated_at: '',
      },
    ];

    const grouped = groupMemberDailyMeals(meals, 'm1');
    expect(grouped).toHaveLength(1);
    expect(grouped[0]).toEqual({
      date: '2026-12-02',
      breakfast: 0.5,
      lunch: 0,
      dinner: 1.5,
      total: 2,
      note: 'Guest; Extra fish',
    });
  });

  test('buildMemberStatementCsv generates clean section headers and exact decimal total credits', () => {
    const house: HouseRow = {
      id: 'h1',
      name: 'Dhaka Bachelor Mess',
      address: 'Mirpur',
      currency_code: 'BDT',
      currency_symbol: '৳',
      invite_code: '',
      shared_expense_policy: 'equal_active',
      created_by: 'u1',
      created_at: '',
      updated_at: '',
    };
    const period: MonthlyPeriodRow = {
      id: 'p1',
      house_id: 'h1',
      year: 2026,
      month: 12,
      label: 'December 2026',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      status: 'open',
      shared_expense_policy: 'equal_active',
      closed_at: null,
      closed_by: null,
      reopened_at: null,
      reopened_by: null,
      reopen_reason: null,
      notes: null,
      created_at: '',
      updated_at: '',
    };
    const member: HouseMemberRow = {
      id: 'm1',
      house_id: 'h1',
      user_id: 'u1',
      display_name: 'Arif',
      email: 'arif@example.com',
      phone: null,
      room_number: '3B',
      role: 'admin',
      status: 'active',
      joined_at: '2026-01-01',
      deactivated_at: null,
      created_at: '',
      updated_at: '',
    };

    const collections: CollectionWithRelations[] = [
      {
        id: 'c1',
        house_id: 'h1',
        period_id: 'p1',
        member_id: 'm1',
        member_name: 'Arif',
        amount: '0.10',
        collection_date: '2026-12-01',
        payment_method: 'cash',
        transaction_ref: null,
        note: null,
        receipt_url: null,
        status: 'approved',
        recorded_by: 'u1',
        approved_by: 'u1',
        approved_at: '',
        rejection_reason: null,
        created_at: '',
        updated_at: '',
      },
    ];
    const expenses: ExpenseWithRelations[] = [
      {
        id: 'e1',
        house_id: 'h1',
        period_id: 'p1',
        category_id: 'cat1',
        category_name: 'Bazar',
        category_color: '#2563eb',
        title: 'Rice',
        description: null,
        amount: '0.20',
        purchase_date: '2026-12-01',
        purchased_by_member_id: 'm1',
        purchased_by_name: 'Arif',
        payment_source: 'personal',
        paid_by_member_id: 'm1',
        paid_by_name: 'Arif',
        payment_method: 'cash',
        is_meal_related: true,
        receipt_url: null,
        status: 'approved',
        submitted_by: 'u1',
        approved_by: 'u1',
        approved_at: '',
        rejection_reason: null,
        created_at: '',
        updated_at: '',
      },
    ];

    const accounting = calculateMonthlyAccounting({
      period,
      members: [member],
      mealEntries: [],
      expenses,
      collections,
      currencySymbol: '৳',
    });

    const csv = buildMemberStatementCsv({
      house,
      period,
      accounting,
      memberAccounting: accounting.members[0],
      memberProfile: member,
      meals: [],
      expenses,
      collections,
    });

    // Section headers should not be prefixed with a formula-escape apostrophe
    expect(csv).not.toContain("'===");
    expect(csv).toContain('[1. FINANCIAL SUMMARY & SETTLEMENT]');
    expect(csv).toContain('Total Member Credits (B),0.30');
  });
});
