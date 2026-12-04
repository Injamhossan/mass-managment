'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Minus, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { calculateMonthlyAccounting } from '@/lib/calculations/accounting-engine';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { cn } from '@/lib/utils';
import type { HouseMemberRow, MonthlyPeriodRow } from '@/types/member.types';
import type { ExpenseRow } from '@/types/expense.types';
import type { CollectionRow } from '@/types/collection.types';
import type { MealEntryRow } from '@/types/meal.types';
import type { PaymentSource, SharedExpensePolicy } from '@/types/database.types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MarketingNavbar } from './marketing-navbar';
import { MarketingFooter } from './marketing-footer';

const DEMO_HOUSE_ID = '00000000-0000-4000-8000-000000000001';
const DEMO_PERIOD_ID = '00000000-0000-4000-8000-000000000010';
const DEMO_CAT_MEAL = '00000000-0000-4000-8000-000000000101';
const DEMO_CAT_UTIL = '00000000-0000-4000-8000-000000000102';

const DEMO_MEMBERS: HouseMemberRow[] = [
  {
    id: 'm1',
    house_id: DEMO_HOUSE_ID,
    user_id: null,
    display_name: 'Arif Rahman',
    email: null,
    phone: null,
    room_number: 'Room 1',
    role: 'admin',
    status: 'active',
    joined_at: '2026-01-01',
    deactivated_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm2',
    house_id: DEMO_HOUSE_ID,
    user_id: null,
    display_name: 'Tanvir Hasan',
    email: null,
    phone: null,
    room_number: 'Room 2',
    role: 'member',
    status: 'active',
    joined_at: '2026-01-01',
    deactivated_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm3',
    house_id: DEMO_HOUSE_ID,
    user_id: null,
    display_name: 'Nabil Karim',
    email: null,
    phone: null,
    room_number: 'Room 3',
    role: 'member',
    status: 'active',
    joined_at: '2026-01-01',
    deactivated_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const SECURITY_SPECS = [
  {
    category: 'Arithmetic Precision',
    specs: [
      '28-digit Decimal.js math (ROUND_HALF_UP) — zero IEEE-754 float drift.',
      'Largest-Remainder Hamilton apportionment guarantees allocated shares reconcile to 0.00.',
      'Zero-meal months return "Not Available" instead of dividing by zero.',
    ],
  },
  {
    category: 'PostgreSQL Isolation',
    specs: [
      'Row Level Security (RLS) enforced across every house table.',
      'Column-level privileges revoke house invite codes from non-admin members.',
      'Closed-period database triggers reject mutations on locked historical months.',
    ],
  },
  {
    category: 'Receipt Storage & Exports',
    specs: [
      'Private house-scoped Supabase Storage bucket with MIME + 5 MB server validation.',
      'Time-limited 5-minute signed preview URLs — never exposed on public URLs.',
      'CSV formula-injection sanitization (=, +, -, @, tab, CR) on every exported cell.',
    ],
  },
  {
    category: 'Application Hardening',
    specs: [
      'Content-Security-Policy, HSTS, X-Frame-Options, and sliding-window rate limiting.',
      'Open-redirect protection on auth callbacks and server-verified JWT session refresh.',
      'Immutable audit logs on approvals, role changes, period closes, and reopens.',
    ],
  },
];

interface MemberMealsState {
  m1: number;
  m2: number;
  m3: number;
}

const DEFAULT_MEALS: MemberMealsState = { m1: 42.5, m2: 48.0, m3: 39.5 };

export function AccountingEngineView({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const [mealBazar, setMealBazar] = useState<number>(10000);
  const [sharedBills, setSharedBills] = useState<number>(1800);
  const [bazarSource, setBazarSource] = useState<PaymentSource>('common_fund');
  const [sharedPolicy, setSharedPolicy] =
    useState<SharedExpensePolicy>('equal_active');
  const [meals, setMeals] = useState<MemberMealsState>(DEFAULT_MEALS);

  const adjustMeal = (id: keyof MemberMealsState, delta: number) => {
    setMeals((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.round((prev[id] + delta) * 2) / 2),
    }));
  };

  const resetDemo = () => {
    setMealBazar(10000);
    setSharedBills(1800);
    setBazarSource('common_fund');
    setSharedPolicy('equal_active');
    setMeals(DEFAULT_MEALS);
  };

  const summary = useMemo(() => {
    const period: Pick<MonthlyPeriodRow, 'id' | 'label' | 'shared_expense_policy'> = {
      id: DEMO_PERIOD_ID,
      label: 'Live Sandbox',
      shared_expense_policy: sharedPolicy,
    };

    const mealEntries: MealEntryRow[] = (['m1', 'm2', 'm3'] as const).map(
      (memberId) => ({
        id: `meal-${memberId}`,
        house_id: DEMO_HOUSE_ID,
        period_id: DEMO_PERIOD_ID,
        member_id: memberId,
        meal_date: '2026-12-01',
        meal_type: 'lunch',
        quantity: meals[memberId],
        note: null,
        created_by: 'u1',
        updated_by: 'u1',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      })
    );

    const expenses: ExpenseRow[] = [
      {
        id: 'exp-bazar',
        house_id: DEMO_HOUSE_ID,
        period_id: DEMO_PERIOD_ID,
        category_id: DEMO_CAT_MEAL,
        title: 'Monthly Bazar',
        description: null,
        purchase_date: '2026-12-05',
        purchased_by_member_id: 'm1',
        payment_source: bazarSource,
        paid_by_member_id: bazarSource === 'personal' ? 'm1' : null,
        payment_method: 'cash',
        is_meal_related: true,
        receipt_url: null,
        status: 'approved',
        submitted_by: 'u1',
        approved_by: 'u1',
        approved_at: '2026-12-05T00:00:00Z',
        rejection_reason: null,
        created_at: '2026-12-05T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
        amount: mealBazar.toFixed(2),
      },
      ...(sharedBills > 0
        ? [
            {
              id: 'exp-util',
              house_id: DEMO_HOUSE_ID,
              period_id: DEMO_PERIOD_ID,
              category_id: DEMO_CAT_UTIL,
              title: 'Wi-Fi, Gas & Cook',
              description: null,
              purchase_date: '2026-12-08',
              purchased_by_member_id: 'm2',
              payment_source: 'common_fund' as const,
              paid_by_member_id: null,
              payment_method: 'bkash' as const,
              is_meal_related: false,
              receipt_url: null,
              status: 'approved' as const,
              submitted_by: 'u1',
              approved_by: 'u1',
              approved_at: '2026-12-08T00:00:00Z',
              rejection_reason: null,
              created_at: '2026-12-08T00:00:00Z',
              updated_at: '2026-12-08T00:00:00Z',
              amount: sharedBills.toFixed(2),
            },
          ]
        : []),
    ];

    const collections: CollectionRow[] = [
      {
        id: 'col-1',
        house_id: DEMO_HOUSE_ID,
        period_id: DEMO_PERIOD_ID,
        member_id: 'm1',
        collection_date: '2026-12-02',
        payment_method: 'bkash',
        transaction_ref: 'BK91A2',
        note: null,
        receipt_url: null,
        status: 'approved',
        recorded_by: 'u1',
        approved_by: 'u1',
        approved_at: '2026-12-02T00:00:00Z',
        rejection_reason: null,
        created_at: '2026-12-02T00:00:00Z',
        updated_at: '2026-12-02T00:00:00Z',
        amount: '4000.00',
      },
      {
        id: 'col-2',
        house_id: DEMO_HOUSE_ID,
        period_id: DEMO_PERIOD_ID,
        member_id: 'm2',
        collection_date: '2026-12-02',
        payment_method: 'nagad',
        transaction_ref: 'NG42C8',
        note: null,
        receipt_url: null,
        status: 'approved',
        recorded_by: 'u1',
        approved_by: 'u1',
        approved_at: '2026-12-02T00:00:00Z',
        rejection_reason: null,
        created_at: '2026-12-02T00:00:00Z',
        updated_at: '2026-12-02T00:00:00Z',
        amount: '4000.00',
      },
      {
        id: 'col-3',
        house_id: DEMO_HOUSE_ID,
        period_id: DEMO_PERIOD_ID,
        member_id: 'm3',
        collection_date: '2026-12-02',
        payment_method: 'rocket',
        transaction_ref: 'RK88M1',
        note: null,
        receipt_url: null,
        status: 'approved',
        recorded_by: 'u1',
        approved_by: 'u1',
        approved_at: '2026-12-02T00:00:00Z',
        rejection_reason: null,
        created_at: '2026-12-02T00:00:00Z',
        updated_at: '2026-12-02T00:00:00Z',
        amount: '4000.00',
      },
    ];

    return calculateMonthlyAccounting({
      period,
      members: DEMO_MEMBERS,
      mealEntries,
      expenses,
      collections,
      currencySymbol: '৳',
    });
  }, [mealBazar, sharedBills, bazarSource, sharedPolicy, meals]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MarketingNavbar isAuthenticated={isAuthenticated} />

      <main className="flex-1">
        {/* 1. Signature Obsidian Architectural Hero (Distinct from every other page) */}
        <section className="bg-[#1d1d1f] text-[#f5f5f7] py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-medium text-[#a1a1a6]">
                Accounting &amp; Security Architecture
              </p>
              <h1 className="text-4xl sm:text-6xl font-semibold tracking-[-0.034em] leading-[1.05] text-white">
                Zero float drift.
                <br />
                Verified every cent.
              </h1>
              <p className="text-base sm:text-lg text-[#a1a1a6] leading-relaxed">
                Spreadsheets silently lose paisas on indivisible splits like ৳10,000 ÷ 3.
                Hishably runs 28-digit Decimal.js with Hamilton cent reconciliation —
                and enforces data isolation inside PostgreSQL itself.
              </p>
            </div>

            {/* Fundamental Double-Entry Identity Strip */}
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-7 space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#a1a1a6]">
                Double-Entry Financial Identity
              </p>
              <p className="font-mono text-sm sm:text-base text-white leading-relaxed">
                Remaining Common Fund + Member Receivables − Member Payables ={' '}
                <span className="text-[#30d158] font-semibold">৳ 0.00</span>
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-xs text-[#a1a1a6]">
                <span>28-digit Decimal.js</span>
                <span>Largest-Remainder Hamilton Split</span>
                <span>Approved-Only Filtering</span>
                <span>Zero-Meal Safe</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Live Interactive Production Accounting Engine Simulator */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-2">
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.028em]">
                  Try the live production engine.
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground">
                  This interactive sandbox executes Hishably&apos;s exact{' '}
                  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                    calculateMonthlyAccounting()
                  </code>{' '}
                  engine live in your browser. Try setting all meals to 0 or switching
                  Common Fund vs Personal Bazar.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={resetDemo}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset defaults
              </Button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Controls Panel (5 cols) */}
              <div className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6 shadow-xs space-y-6 lg:col-span-5">
                {/* Preset Scenarios */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Quick edge-case tests
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMealBazar(10000);
                        setSharedBills(0);
                        setMeals({ m1: 30, m2: 30, m3: 30 });
                      }}
                      className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-foreground transition-transform active:scale-95 hover:bg-secondary/80 cursor-pointer"
                    >
                      ৳10,000 ÷ 3 split
                    </button>
                    <button
                      type="button"
                      onClick={() => setMeals({ m1: 0, m2: 0, m3: 0 })}
                      className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-foreground transition-transform active:scale-95 hover:bg-secondary/80 cursor-pointer"
                    >
                      Zero meals
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBazarSource((s) =>
                          s === 'common_fund' ? 'personal' : 'common_fund'
                        )
                      }
                      className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-foreground transition-transform active:scale-95 hover:bg-secondary/80 cursor-pointer"
                    >
                      Flip cash source
                    </button>
                  </div>
                </div>

                {/* Bazar & Shared Controls */}
                <div className="space-y-4 border-t border-border/60 pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Meal Bazar Expense</p>
                      <p className="text-[11px] text-muted-foreground">
                        Bought by Arif Rahman
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMealBazar((v) => Math.max(0, v - 500))}
                        aria-label="Decrease meal bazar"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-20 text-center text-sm font-semibold tabular-nums">
                        ৳ {mealBazar.toLocaleString('en-BD')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMealBazar((v) => v + 500)}
                        aria-label="Increase meal bazar"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Shared Utilities</p>
                      <p className="text-[11px] text-muted-foreground">
                        Wi-Fi, gas, cook bill
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSharedBills((v) => Math.max(0, v - 300))}
                        aria-label="Decrease shared bills"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-20 text-center text-sm font-semibold tabular-nums">
                        ৳ {sharedBills.toLocaleString('en-BD')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSharedBills((v) => v + 300)}
                        aria-label="Increase shared bills"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Payment Source & Split Policy Segmented Controls */}
                <div className="space-y-3 border-t border-border/60 pt-5">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Bazar paid from
                    </p>
                    <div className="grid grid-cols-2 rounded-full bg-secondary p-1 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setBazarSource('common_fund')}
                        className={cn(
                          'rounded-full py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                          bazarSource === 'common_fund'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground'
                        )}
                      >
                        Common Fund
                      </button>
                      <button
                        type="button"
                        onClick={() => setBazarSource('personal')}
                        className={cn(
                          'rounded-full py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                          bazarSource === 'personal'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground'
                        )}
                      >
                        Arif&apos;s Pocket
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Shared bill policy
                    </p>
                    <div className="grid grid-cols-2 rounded-full bg-secondary p-1 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setSharedPolicy('equal_active')}
                        className={cn(
                          'rounded-full py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                          sharedPolicy === 'equal_active'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground'
                        )}
                      >
                        Equal Active
                      </button>
                      <button
                        type="button"
                        onClick={() => setSharedPolicy('proportional_meals')}
                        className={cn(
                          'rounded-full py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                          sharedPolicy === 'proportional_meals'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground'
                        )}
                      >
                        By Meals
                      </button>
                    </div>
                  </div>
                </div>

                {/* Member Meal Steppers */}
                <div className="space-y-2.5 border-t border-border/60 pt-5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Member monthly meals (each deposited ৳ 4,000)
                  </p>
                  {DEMO_MEMBERS.map((m) => {
                    const key = m.id as keyof MemberMealsState;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 py-1"
                      >
                        <span className="text-sm font-medium">{m.display_name}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustMeal(key, -0.5)}
                            aria-label={`Decrease ${m.display_name} meals`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-12 text-center text-sm font-semibold tabular-nums">
                            {meals[key].toFixed(1)}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustMeal(key, 0.5)}
                            aria-label={`Increase ${m.display_name} meals`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Live Output Panel (7 cols) */}
              <div className="flex flex-col justify-between gap-5 rounded-3xl border border-border/60 bg-card p-5 sm:p-6 shadow-xs lg:col-span-7">
                <div className="space-y-5">
                  {/* Live KPI Row */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl bg-background p-4">
                      <p className="text-xs text-muted-foreground">Meal Rate</p>
                      <p className="mt-1 text-xl font-semibold tracking-[-0.02em] tabular-nums">
                        {summary.mealRateDisplay}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {formatMeals(summary.totalMeals)} total meals
                      </p>
                    </div>
                    <div className="rounded-2xl bg-background p-4">
                      <p className="text-xs text-muted-foreground">Common Fund Cash</p>
                      <p
                        className={cn(
                          'mt-1 text-xl font-semibold tracking-[-0.02em] tabular-nums',
                          summary.remainingCommonFundBalanceNumber >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        )}
                      >
                        {formatCurrency(summary.remainingCommonFundBalance, '৳')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        After common-fund spend
                      </p>
                    </div>
                    <div className="rounded-2xl bg-background p-4">
                      <p className="text-xs text-muted-foreground">Discrepancy</p>
                      <p className="mt-1 text-xl font-semibold tracking-[-0.02em] tabular-nums text-emerald-700 dark:text-emerald-400">
                        ৳ {summary.ledgerDiscrepancy}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {summary.isLedgerBalanced ? 'Exact balance' : 'Awaiting meals'}
                      </p>
                    </div>
                  </div>

                  {/* Live Settlement Table */}
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="pl-0">Member</TableHead>
                          <TableHead className="text-right">Meal Cost</TableHead>
                          <TableHead className="text-right">Shared</TableHead>
                          <TableHead className="text-right">Credit</TableHead>
                          <TableHead className="text-right pr-0">Net Balance</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="tabular-nums">
                        {summary.members.map((row) => (
                          <TableRow key={row.memberId}>
                            <TableCell className="pl-0 font-medium">
                              {row.memberName}
                              <span className="block text-[11px] font-normal text-muted-foreground">
                                {formatMeals(row.totalMeals)} meals
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(row.mealCost, '৳')}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(row.sharedCost, '৳')}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(
                                row.approvedContributionsNumber +
                                  row.personalExpensesPaidNumber,
                                '৳'
                              )}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'text-right pr-0 font-semibold',
                                row.netBalanceNumber > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : row.netBalanceNumber < 0
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-muted-foreground'
                              )}
                            >
                              {formatCurrency(row.netBalance, '৳', { signed: true })}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Live Verification Strip */}
                <div
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs',
                    summary.isLedgerBalanced
                      ? 'bg-emerald-500/[0.08] text-emerald-800 dark:bg-emerald-400/[0.11] dark:text-emerald-300'
                      : 'bg-amber-500/[0.1] text-amber-900 dark:bg-amber-400/[0.12] dark:text-amber-200'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span className="font-medium">
                      {summary.isLedgerBalanced
                        ? `Fund (${formatCurrency(summary.remainingCommonFundBalance, '৳')}) + Receivables (${formatCurrency(summary.totalReceivables, '৳')}) = Payables (${formatCurrency(summary.totalPayables, '৳')})`
                        : `Unallocated meal bazar: ${formatCurrency(summary.unallocatedMealExpenses, '৳')} — log at least 0.5 meal to allocate.`}
                    </span>
                  </div>
                  <Badge variant={summary.isLedgerBalanced ? 'positive' : 'warning'}>
                    {summary.isLedgerBalanced ? 'Balanced' : 'Zero-Meal Guard'}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Apple Tech-Specs Style Security & Isolation Matrix */}
        <section className="border-t border-border/60 bg-card py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.028em]">
                Technical specifications.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                Security controls enforced across database, storage, and application layers.
              </p>
            </div>

            <div className="divide-y divide-border/70 border-y border-border/70">
              {SECURITY_SPECS.map((group) => (
                <div
                  key={group.category}
                  className="grid gap-4 py-7 sm:grid-cols-12"
                >
                  <h3 className="text-sm font-semibold text-foreground sm:col-span-4">
                    {group.category}
                  </h3>
                  <ul className="space-y-2 text-sm text-muted-foreground sm:col-span-8 leading-relaxed">
                    {group.specs.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-start justify-between gap-4 pt-4 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Every Hishably plan — including Starter Free — runs on this exact engine.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild>
                  <Link href={isAuthenticated ? '/dashboard' : '/register'}>
                    {isAuthenticated ? 'Open Dashboard' : 'Start Free'}
                  </Link>
                </Button>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                >
                  Compare plans
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
