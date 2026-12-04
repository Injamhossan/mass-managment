import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getConfiguredOwnerEmails } from '@/lib/supabase/admin';
import {
  buildCategoryExpenseSummary,
  buildDailyExpenseSeries,
  buildDailyMealSeries,
  buildGroceryContributors,
  calculateMonthlyAccounting,
  type DailyExpensePoint,
  type DailyMealPoint,
} from '@/lib/calculations/accounting-engine';
import type {
  MonthlyAccountingSummary,
  SettlementRecordRow,
} from '@/types/accounting.types';
import type { CollectionWithRelations } from '@/types/collection.types';
import type {
  CategoryExpenseSummary,
  ExpenseCategoryRow,
  ExpenseWithRelations,
  GroceryContributorSummary,
} from '@/types/expense.types';
import type { MealEntryWithMember } from '@/types/meal.types';
import type {
  AuditLogRow,
  AuthHouseContext,
  HouseMemberRow,
  HouseRow,
  MonthlyPeriodRow,
  ProfileRow,
} from '@/types/member.types';

export const PERIOD_COOKIE_NAME = 'messmate_period_id';

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
});

export const getAuthHouseContext = cache(async (): Promise<AuthHouseContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();

  // Profile + memberships are independent: fetch them in parallel (1 round trip, not 2)
  const [{ data: profileData }, { data: memberships }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('house_members')
      .select('*')
      .eq('user_id', user.id)
      .order('status', { ascending: true }) // 'active' before 'inactive'
      .order('created_at', { ascending: true }),
  ]);

  const profile: ProfileRow = profileData ?? {
    id: user.id,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Member',
    email: user.email ?? '',
    phone: (user.user_metadata?.phone as string | undefined) ?? null,
    avatar_url: null,
    created_at: user.created_at,
    updated_at: user.created_at,
  };

  const currentMember = memberships?.[0];
  if (!currentMember) return null;

  const isAdmin =
    currentMember.role === 'admin' && currentMember.status === 'active';

  // House row + (admin-only) invite code are independent: fetch in parallel.
  // invite_code is protected by a PostgreSQL column privilege + admin-only RPC.
  const [{ data: houseData }, inviteCode] = await Promise.all([
    supabase
      .from('houses')
      .select(
        'id, name, address, currency_code, currency_symbol, shared_expense_policy, created_by, created_at, updated_at'
      )
      .eq('id', currentMember.house_id)
      .single(),
    isAdmin
      ? (async () => {
          const { data: rpcCode, error: rpcErr } = await supabase.rpc(
            'get_house_invite_code',
            { p_house_id: currentMember.house_id }
          );
          if (!rpcErr && typeof rpcCode === 'string') return rpcCode;
          // Graceful fallback if migration 005 has not been applied yet
          const { data: fallback } = await supabase
            .from('houses')
            .select('invite_code')
            .eq('id', currentMember.house_id)
            .maybeSingle();
          return fallback?.invite_code ?? '';
        })()
      : Promise.resolve(''),
  ]);

  if (!houseData) return null;

  const safeHouse: HouseRow = {
    ...houseData,
    invite_code: inviteCode,
  };

  return {
    userId: user.id,
    userEmail: user.email ?? profile.email,
    profile,
    house: safeHouse,
    currentMember,
    isAdmin,
  };
});

export async function requireAuthHouseContext(): Promise<AuthHouseContext> {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  const ctx = await getAuthHouseContext();
  if (!ctx) {
    // Pure Website Owners / Super Admins belong in /super-admin, never /onboarding
    const email = (user.email ?? '').toLowerCase();
    if (email && getConfiguredOwnerEmails().includes(email)) {
      redirect('/super-admin');
    }
    const supabase = await createClient();
    const { data: platformAdmin } = await supabase
      .from('platform_admins')
      .select('is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (platformAdmin?.is_active) {
      redirect('/super-admin');
    }
    redirect('/onboarding');
  }
  return ctx;
}

type HousePeriods = {
  periods: MonthlyPeriodRow[];
  selectedPeriod: MonthlyPeriodRow;
  previousPeriod: MonthlyPeriodRow | null;
};

async function fetchHousePeriods(
  houseId: string,
  requestedPeriodId: string | null
): Promise<HousePeriods> {
  const supabase = await createClient();

  const loadPeriods = () =>
    supabase
      .from('monthly_periods')
      .select('*')
      .eq('house_id', houseId)
      .order('year', { ascending: false })
      .order('month', { ascending: false });

  const cookieStorePromise = cookies();
  let { data: periodsData, error } = await loadPeriods();

  // Only create the current-month period when a new calendar month has started
  // (saves an RPC round trip on almost every navigation).
  const now = new Date();
  const latest = periodsData?.[0];
  const isCurrentMonthPresent =
    !!latest &&
    (latest.year > now.getFullYear() ||
      (latest.year === now.getFullYear() && latest.month >= now.getMonth() + 1));
  if (!error && !isCurrentMonthPresent) {
    await supabase.rpc('ensure_current_monthly_period', { p_house_id: houseId });
    ({ data: periodsData, error } = await loadPeriods());
  }

  if (error || !periodsData || periodsData.length === 0) {
    throw new Error(error?.message || 'No monthly accounting periods found for this house.');
  }

  const cookieStore = await cookieStorePromise;
  const cookiePeriodId = cookieStore.get(PERIOD_COOKIE_NAME)?.value;
  const preferredId = requestedPeriodId || cookiePeriodId;

  const selectedIndex = preferredId
    ? periodsData.findIndex((p) => p.id === preferredId)
    : 0;
  const safeIndex = selectedIndex >= 0 ? selectedIndex : 0;

  return {
    periods: periodsData,
    selectedPeriod: periodsData[safeIndex],
    previousPeriod: periodsData[safeIndex + 1] ?? null,
  };
}

// Memoized per request: the dashboard layout and the page both need this
const cachedHousePeriods = cache(fetchHousePeriods);

export async function getHousePeriodsAndSelected(
  houseId: string,
  requestedPeriodId?: string | null
): Promise<HousePeriods> {
  return cachedHousePeriods(houseId, requestedPeriodId ?? null);
}

export interface PeriodFullDataset {
  period: MonthlyPeriodRow;
  members: HouseMemberRow[];
  categories: ExpenseCategoryRow[];
  meals: MealEntryWithMember[];
  expenses: ExpenseWithRelations[];
  collections: CollectionWithRelations[];
  settlementRecords: SettlementRecordRow[];
  accounting: MonthlyAccountingSummary;
  categorySummary: CategoryExpenseSummary[];
  groceryContributors: GroceryContributorSummary[];
  dailyExpenseSeries: DailyExpensePoint[];
  dailyMealSeries: DailyMealPoint[];
}

export async function getPeriodFullDataset(
  house: HouseRow,
  period: MonthlyPeriodRow
): Promise<PeriodFullDataset> {
  const supabase = await createClient();

  const [
    membersRes,
    categoriesRes,
    mealsRes,
    expensesRes,
    collectionsRes,
    settlementsRes,
  ] = await Promise.all([
    supabase
      .from('house_members')
      .select('*')
      .eq('house_id', house.id)
      .order('role', { ascending: true })
      .order('display_name', { ascending: true }),
    supabase
      .from('expense_categories')
      .select('*')
      .eq('house_id', house.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('meal_entries')
      .select('*')
      .eq('period_id', period.id)
      .order('meal_date', { ascending: false }),
    supabase
      .from('expenses')
      .select('*')
      .eq('period_id', period.id)
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('collections')
      .select('*')
      .eq('period_id', period.id)
      .order('collection_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('settlement_records')
      .select('*')
      .eq('period_id', period.id),
  ]);

  const members: HouseMemberRow[] = membersRes.data ?? [];
  const categories: ExpenseCategoryRow[] = categoriesRes.data ?? [];
  const rawMeals = mealsRes.data ?? [];
  const rawExpenses = expensesRes.data ?? [];
  const rawCollections = collectionsRes.data ?? [];
  const settlementRecords: SettlementRecordRow[] = settlementsRes.data ?? [];

  const memberNameMap = new Map(members.map((m) => [m.id, m.display_name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const meals: MealEntryWithMember[] = rawMeals.map((m) => ({
    ...m,
    member_name: memberNameMap.get(m.member_id) ?? 'Unknown',
  }));

  const expenses: ExpenseWithRelations[] = rawExpenses.map((e) => {
    const cat = categoryMap.get(e.category_id);
    return {
      ...e,
      category_name: cat?.name ?? 'Other',
      category_color: cat?.color ?? '#64748b',
      purchased_by_name: memberNameMap.get(e.purchased_by_member_id) ?? 'Unknown',
      paid_by_name: e.paid_by_member_id
        ? memberNameMap.get(e.paid_by_member_id) ?? 'Unknown'
        : null,
    };
  });

  const collections: CollectionWithRelations[] = rawCollections.map((c) => ({
    ...c,
    member_name: memberNameMap.get(c.member_id) ?? 'Unknown',
  }));

  const accounting = calculateMonthlyAccounting({
    period,
    members,
    mealEntries: rawMeals,
    expenses: rawExpenses,
    collections: rawCollections,
    settlementRecords,
    currencySymbol: house.currency_symbol,
  });

  return {
    period,
    members,
    categories,
    meals,
    expenses,
    collections,
    settlementRecords,
    accounting,
    categorySummary: buildCategoryExpenseSummary(rawExpenses, categories),
    groceryContributors: buildGroceryContributors(rawExpenses, members),
    dailyExpenseSeries: buildDailyExpenseSeries(rawExpenses),
    dailyMealSeries: buildDailyMealSeries(rawMeals),
  };
}

export interface PeriodArchiveSummary {
  period: MonthlyPeriodRow;
  totalMeals: number;
  totalExpenses: number;
  mealEligibleExpenses: number;
  sharedExpenses: number;
  totalCollections: number;
  remainingCommonFund: number;
  mealRateNumber: number | null;
  mealRateDisplay: string;
  pendingCount: number;
}

export async function getAllPeriodsArchive(
  house: HouseRow,
  periods: MonthlyPeriodRow[]
): Promise<PeriodArchiveSummary[]> {
  const supabase = await createClient();
  const [membersRes, mealsRes, expensesRes, collectionsRes] = await Promise.all([
    supabase.from('house_members').select('*').eq('house_id', house.id),
    supabase.from('meal_entries').select('*').eq('house_id', house.id),
    supabase.from('expenses').select('*').eq('house_id', house.id),
    supabase.from('collections').select('*').eq('house_id', house.id),
  ]);

  const members = membersRes.data ?? [];
  const allMeals = mealsRes.data ?? [];
  const allExpenses = expensesRes.data ?? [];
  const allCollections = collectionsRes.data ?? [];

  return periods.map((period) => {
    const pMeals = allMeals.filter((m) => m.period_id === period.id);
    const pExpenses = allExpenses.filter((e) => e.period_id === period.id);
    const pCollections = allCollections.filter((c) => c.period_id === period.id);

    const acc = calculateMonthlyAccounting({
      period,
      members,
      mealEntries: pMeals,
      expenses: pExpenses,
      collections: pCollections,
      currencySymbol: house.currency_symbol,
    });

    return {
      period,
      totalMeals: acc.totalMeals,
      totalExpenses: acc.totalExpensesNumber,
      mealEligibleExpenses: acc.mealEligibleExpensesNumber,
      sharedExpenses: acc.sharedExpensesNumber,
      totalCollections: acc.totalApprovedContributionsNumber,
      remainingCommonFund: acc.remainingCommonFundBalanceNumber,
      mealRateNumber: acc.mealRateNumber,
      mealRateDisplay: acc.mealRateDisplay,
      pendingCount: acc.pendingExpensesCount + acc.pendingCollectionsCount,
    };
  });
}

export async function getHouseAuditLogs(
  houseId: string,
  limit = 100
): Promise<AuditLogRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('house_id', houseId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getPendingApprovalCounts(periodId: string): Promise<{
  expenses: number;
  collections: number;
  total: number;
}> {
  const supabase = await createClient();
  const [expRes, colRes] = await Promise.all([
    supabase
      .from('expenses')
      .select('id', { count: 'exact', head: true })
      .eq('period_id', periodId)
      .eq('status', 'pending'),
    supabase
      .from('collections')
      .select('id', { count: 'exact', head: true })
      .eq('period_id', periodId)
      .eq('status', 'pending'),
  ]);
  const expenses = expRes.count ?? 0;
  const collections = colRes.count ?? 0;
  return { expenses, collections, total: expenses + collections };
}
