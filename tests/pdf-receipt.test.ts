import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  getPdfCurrencyLabel,
  renderMemberReceiptPdfDoc,
} from '@/lib/exports/pdf';
import { calculateMonthlyAccounting } from '@/lib/calculations/accounting-engine';
import type { HouseMemberRow, HouseRow, MonthlyPeriodRow } from '@/types/member.types';
import type { MealEntryWithMember } from '@/types/meal.types';
import type { ExpenseWithRelations } from '@/types/expense.types';
import type { CollectionWithRelations } from '@/types/collection.types';

describe('Member Receipt PDF Renderer', () => {
  const house: HouseRow = {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Uttara Bachelor Mess',
    address: 'Sector 7, Uttara, Dhaka',
    currency_code: 'BDT',
    currency_symbol: '৳',
    invite_code: '',
    shared_expense_policy: 'equal_active',
    created_by: 'u1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const period: MonthlyPeriodRow = {
    id: '00000000-0000-4000-8000-000000000010',
    house_id: house.id,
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
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  const members: HouseMemberRow[] = [
    {
      id: 'm1',
      house_id: house.id,
      user_id: 'u1',
      display_name: 'Arif Rahman',
      email: 'arif@example.com',
      phone: '+880 1712-345678',
      room_number: '3B',
      role: 'admin',
      status: 'active',
      joined_at: '2026-01-01',
      deactivated_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'm2',
      house_id: house.id,
      user_id: 'u2',
      display_name: 'Babul Mia',
      email: 'babul@example.com',
      phone: null,
      room_number: '2A',
      role: 'member',
      status: 'active',
      joined_at: '2026-01-01',
      deactivated_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  test('getPdfCurrencyLabel falls back to ISO code for non-ASCII symbols like ৳', () => {
    expect(getPdfCurrencyLabel({ currency_symbol: '৳', currency_code: 'BDT' })).toBe('BDT');
    expect(getPdfCurrencyLabel({ currency_symbol: 'TK', currency_code: 'BDT' })).toBe('TK');
    expect(getPdfCurrencyLabel({ currency_symbol: '$', currency_code: 'USD' })).toBe('$');
  });

  test('renders multi-section A-Z Member Receipt PDF with pagination and receipt metadata', () => {
    const meals: MealEntryWithMember[] = Array.from({ length: 20 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return {
        id: `ml-${i}`,
        house_id: house.id,
        period_id: period.id,
        member_id: 'm1',
        member_name: 'Arif Rahman',
        meal_date: `2026-12-${day}`,
        meal_type: 'lunch',
        quantity: 1.5,
        note: i === 0 ? 'Guest lunch' : null,
        created_by: 'u1',
        updated_by: 'u1',
        created_at: '',
        updated_at: '',
      };
    });

    const expenses: ExpenseWithRelations[] = [
      {
        id: 'e1',
        house_id: house.id,
        period_id: period.id,
        category_id: 'c1',
        category_name: 'Fish & Meat',
        category_color: '#0071e3',
        title: 'Weekly Bazar',
        description: null,
        amount: '3000.00',
        purchase_date: '2026-12-03',
        purchased_by_member_id: 'm1',
        purchased_by_name: 'Arif Rahman',
        payment_source: 'personal',
        paid_by_member_id: 'm1',
        paid_by_name: 'Arif Rahman',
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
      {
        id: 'e2',
        house_id: house.id,
        period_id: period.id,
        category_id: 'c2',
        category_name: 'Internet',
        category_color: '#10b981',
        title: 'Fiber Broadband',
        description: null,
        amount: '1000.00',
        purchase_date: '2026-12-05',
        purchased_by_member_id: 'm2',
        purchased_by_name: 'Babul Mia',
        payment_source: 'common_fund',
        paid_by_member_id: null,
        paid_by_name: null,
        payment_method: 'bank',
        is_meal_related: false,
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

    const collections: CollectionWithRelations[] = [
      {
        id: 'col1',
        house_id: house.id,
        period_id: period.id,
        member_id: 'm1',
        member_name: 'Arif Rahman',
        amount: '2000.00',
        collection_date: '2026-12-01',
        payment_method: 'bkash',
        transaction_ref: 'TXN-1001',
        note: 'Advance deposit',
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

    const accounting = calculateMonthlyAccounting({
      period,
      members,
      mealEntries: meals,
      expenses,
      collections,
      currencySymbol: '৳',
    });

    const arifAcc = accounting.members.find((m) => m.memberId === 'm1')!;
    const doc = renderMemberReceiptPdfDoc(jsPDF, autoTable, {
      house,
      period,
      accounting,
      memberAccounting: arifAcc,
      memberProfile: members[0],
      meals,
      expenses,
      collections,
    });

    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    const pdfRaw = doc.output();
    expect(pdfRaw.startsWith('%PDF-')).toBe(true);
    expect(pdfRaw).toContain('RCPT-202612-ARIFRA');
    expect(pdfRaw).toContain('MessMate');
    expect(pdfRaw).toContain('Page 1 of');
  });
});
