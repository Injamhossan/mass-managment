import { createAdminClient } from '@/lib/supabase/admin';
import {
  DEFAULT_PLATFORM_SETTINGS,
  mapPlatformSettingsRow,
} from '@/lib/platform/guards';
import type {
  PlatformAdminContext,
  PlatformHouseSummary,
  PlatformOverviewMetrics,
  PlatformUserSummary,
  SuperAdminDashboardData,
} from '@/types/platform.types';
import type { PlatformPlanSlug } from '@/types/database.types';

function toSafeNumber(val: string | number | null | undefined): number {
  if (val === null || val === undefined) return 0;
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Loads the complete cross-platform executive dataset for the verified Website Owner /
 * Super Admin. Only invoke AFTER `requirePlatformAdminContext()` or
 * `getPlatformAdminContext()` succeeds.
 */
export async function getSuperAdminDashboardData(
  admin: PlatformAdminContext
): Promise<SuperAdminDashboardData> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    throw new Error(
      'Server admin key (SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY) is not configured.'
    );
  }

  const [
    authUsersRes,
    profilesRes,
    platformAdminsRes,
    userControlsRes,
    housesRes,
    houseMembersRes,
    houseControlsRes,
    periodsRes,
    expensesRes,
    collectionsRes,
    settingsRes,
    auditLogsRes,
    houseAuditLogsRes,
  ] = await Promise.all([
    adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    adminClient.from('profiles').select('*'),
    adminClient.from('platform_admins').select('*'),
    adminClient.from('user_account_controls').select('*'),
    adminClient.from('houses').select('*').order('created_at', { ascending: false }),
    adminClient.from('house_members').select('*'),
    adminClient.from('house_platform_controls').select('*'),
    adminClient
      .from('monthly_periods')
      .select('id, house_id, label, year, month, status')
      .order('year', { ascending: false })
      .order('month', { ascending: false }),
    adminClient.from('expenses').select('house_id, amount, status'),
    adminClient.from('collections').select('house_id, amount, status'),
    adminClient.from('platform_settings').select('*').eq('id', true).maybeSingle(),
    adminClient
      .from('platform_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    adminClient
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150),
  ]);

  const settings = settingsRes.error
    ? DEFAULT_PLATFORM_SETTINGS
    : mapPlatformSettingsRow(settingsRes.data);

  const profiles = profilesRes.data ?? [];
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const platformAdminById = new Map(
    (platformAdminsRes.data ?? []).map((pa) => [pa.user_id, pa])
  );
  const userControlById = new Map(
    (userControlsRes.data ?? []).map((uc) => [uc.user_id, uc])
  );
  const houseControlById = new Map(
    (houseControlsRes.data ?? []).map((hc) => [hc.house_id, hc])
  );

  const houses = housesRes.data ?? [];
  const houseById = new Map(houses.map((h) => [h.id, h]));
  const members = houseMembersRes.data ?? [];
  const periods = periodsRes.data ?? [];
  const expenses = expensesRes.data ?? [];
  const collections = collectionsRes.data ?? [];

  // Map memberships by user_id and house_id
  const membershipsByUser = new Map<string, typeof members>();
  const membersByHouse = new Map<string, typeof members>();
  for (const m of members) {
    if (m.user_id) {
      const list = membershipsByUser.get(m.user_id) ?? [];
      list.push(m);
      membershipsByUser.set(m.user_id, list);
    }
    const hList = membersByHouse.get(m.house_id) ?? [];
    hList.push(m);
    membersByHouse.set(m.house_id, hList);
  }

  // Build unified user summaries combining auth.users + profiles + controls
  const authUsers = authUsersRes.data?.users ?? [];
  const seenUserIds = new Set<string>();
  const users: PlatformUserSummary[] = [];

  for (const au of authUsers) {
    seenUserIds.add(au.id);
    const prof = profileById.get(au.id);
    const pa = platformAdminById.get(au.id);
    const ctrl = userControlById.get(au.id);
    const userMemberships = (membershipsByUser.get(au.id) ?? []).map((m) => ({
      memberId: m.id,
      houseId: m.house_id,
      houseName: houseById.get(m.house_id)?.name ?? 'Unknown House',
      displayName: m.display_name,
      role: m.role,
      status: m.status,
    }));

    users.push({
      id: au.id,
      email: au.email ?? prof?.email ?? '',
      fullName:
        prof?.full_name ||
        (au.user_metadata?.full_name as string | undefined) ||
        au.email?.split('@')[0] ||
        'Unnamed User',
      phone: prof?.phone ?? (au.user_metadata?.phone as string | undefined) ?? null,
      createdAt: au.created_at,
      lastSignInAt: au.last_sign_in_at ?? null,
      emailConfirmedAt: au.email_confirmed_at ?? null,
      platformRole: pa?.is_active ? pa.role : null,
      isPlatformAdminActive: Boolean(pa?.is_active),
      isSuspended: Boolean(ctrl?.is_suspended),
      suspendedReason: ctrl?.suspended_reason ?? null,
      suspendedAt: ctrl?.suspended_at ?? null,
      canCreateHouse: ctrl?.can_create_house ?? true,
      canUploadReceipts: ctrl?.can_upload_receipts ?? true,
      adminNotes: ctrl?.admin_notes ?? null,
      memberships: userMemberships,
    });
  }

  // Fallback for any profile rows not returned by listUsers pagination
  for (const prof of profiles) {
    if (seenUserIds.has(prof.id)) continue;
    const pa = platformAdminById.get(prof.id);
    const ctrl = userControlById.get(prof.id);
    const userMemberships = (membershipsByUser.get(prof.id) ?? []).map((m) => ({
      memberId: m.id,
      houseId: m.house_id,
      houseName: houseById.get(m.house_id)?.name ?? 'Unknown House',
      displayName: m.display_name,
      role: m.role,
      status: m.status,
    }));
    users.push({
      id: prof.id,
      email: prof.email,
      fullName: prof.full_name || prof.email.split('@')[0] || 'User',
      phone: prof.phone,
      createdAt: prof.created_at,
      lastSignInAt: null,
      emailConfirmedAt: null,
      platformRole: pa?.is_active ? pa.role : null,
      isPlatformAdminActive: Boolean(pa?.is_active),
      isSuspended: Boolean(ctrl?.is_suspended),
      suspendedReason: ctrl?.suspended_reason ?? null,
      suspendedAt: ctrl?.suspended_at ?? null,
      canCreateHouse: ctrl?.can_create_house ?? true,
      canUploadReceipts: ctrl?.can_upload_receipts ?? true,
      adminNotes: ctrl?.admin_notes ?? null,
      memberships: userMemberships,
    });
  }

  users.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Aggregate periods, expenses, collections per house
  const periodsByHouse = new Map<string, typeof periods>();
  for (const p of periods) {
    const list = periodsByHouse.get(p.house_id) ?? [];
    list.push(p);
    periodsByHouse.set(p.house_id, list);
  }

  const approvedExpenseByHouse = new Map<string, number>();
  const pendingByHouse = new Map<string, number>();
  let totalExpensesVolume = 0;

  for (const e of expenses) {
    if (e.status === 'approved') {
      const amt = toSafeNumber(e.amount);
      totalExpensesVolume += amt;
      approvedExpenseByHouse.set(
        e.house_id,
        (approvedExpenseByHouse.get(e.house_id) ?? 0) + amt
      );
    } else if (e.status === 'pending') {
      pendingByHouse.set(e.house_id, (pendingByHouse.get(e.house_id) ?? 0) + 1);
    }
  }

  const approvedCollectionByHouse = new Map<string, number>();
  let totalCollectionsVolume = 0;

  for (const c of collections) {
    if (c.status === 'approved') {
      const amt = toSafeNumber(c.amount);
      totalCollectionsVolume += amt;
      approvedCollectionByHouse.set(
        c.house_id,
        (approvedCollectionByHouse.get(c.house_id) ?? 0) + amt
      );
    } else if (c.status === 'pending') {
      pendingByHouse.set(c.house_id, (pendingByHouse.get(c.house_id) ?? 0) + 1);
    }
  }

  const planCounts: Record<PlatformPlanSlug, number> = {
    free: 0,
    pro: 0,
    hostel: 0,
  };

  const userEmailById = new Map(users.map((u) => [u.id, u.email]));

  const houseSummaries: PlatformHouseSummary[] = houses.map((h) => {
    const hMembers = membersByHouse.get(h.id) ?? [];
    const hPeriods = periodsByHouse.get(h.id) ?? [];
    const hCtrl = houseControlById.get(h.id);
    const planSlug: PlatformPlanSlug = hCtrl?.plan_slug ?? 'free';
    planCounts[planSlug] += 1;

    return {
      id: h.id,
      name: h.name,
      address: h.address,
      currencyCode: h.currency_code,
      currencySymbol: h.currency_symbol,
      inviteCode: h.invite_code,
      createdAt: h.created_at,
      ownerEmail: userEmailById.get(h.created_by) ?? null,
      activeMemberCount: hMembers.filter((m) => m.status === 'active').length,
      totalMemberCount: hMembers.length,
      periodCount: hPeriods.length,
      approvedExpenseTotal: approvedExpenseByHouse.get(h.id) ?? 0,
      approvedCollectionTotal: approvedCollectionByHouse.get(h.id) ?? 0,
      pendingApprovalCount: pendingByHouse.get(h.id) ?? 0,
      planSlug,
      subscriptionStatus: hCtrl?.subscription_status ?? 'grandfathered',
      isSuspended: Boolean(hCtrl?.is_suspended),
      suspendedReason: hCtrl?.suspended_reason ?? null,
      maxMembersOverride: hCtrl?.max_members_override ?? null,
      allowExportsOverride: hCtrl?.allow_exports_override ?? null,
      allowReceiptUploadsOverride: hCtrl?.allow_receipt_uploads_override ?? null,
      expiresAt: hCtrl?.expires_at ?? null,
      adminNotes: hCtrl?.admin_notes ?? null,
      recentPeriods: hPeriods.slice(0, 6).map((p) => ({
        id: p.id,
        label: p.label,
        year: p.year,
        month: p.month,
        status: p.status,
      })),
    };
  });

  const metrics: PlatformOverviewMetrics = {
    totalUsers: users.length,
    totalHouses: houses.length,
    totalActiveMembers: members.filter((m) => m.status === 'active').length,
    totalPeriods: periods.length,
    totalExpensesVolume,
    totalCollectionsVolume,
    suspendedUsersCount: users.filter((u) => u.isSuspended).length,
    suspendedHousesCount: houseSummaries.filter((h) => h.isSuspended).length,
    platformAdminsCount: users.filter((u) => u.isPlatformAdminActive).length,
    planCounts,
  };

  const houseAuditLogs = (houseAuditLogsRes.data ?? []).map((row) => ({
    id: row.id,
    houseId: row.house_id,
    houseName: houseById.get(row.house_id)?.name ?? 'Unknown House',
    actorName: row.actor_name,
    action: row.action,
    entityType: row.entity_type,
    reason: row.reason,
    oldData: row.old_data,
    newData: row.new_data,
    createdAt: row.created_at,
  }));

  return {
    admin,
    settings,
    metrics,
    users,
    houses: houseSummaries,
    auditLogs: auditLogsRes.data ?? [],
    houseAuditLogs,
  };
}
