'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPlatformAdminContext } from '@/lib/platform/guards';
import { handleSafeError, isValidUuid } from '@/lib/security/errors';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  setPlatformAdminRoleSchema,
  superAdminMemberActionSchema,
  superAdminReopenPeriodSchema,
  updateHouseControlSchema,
  updatePlatformSettingsSchema,
  updateUserControlSchema,
  updateUserProfileByAdminSchema,
  type SetPlatformAdminRoleInput,
  type SuperAdminMemberActionInput,
  type SuperAdminReopenPeriodInput,
  type UpdateHouseControlInput,
  type UpdatePlatformSettingsInput,
  type UpdateUserControlInput,
  type UpdateUserProfileByAdminInput,
} from '@/lib/validations/platform.schema';
import type { ActionResult } from '@/types/accounting.types';
import type { Database, Json } from '@/types/database.types';
import type { PlatformAdminContext } from '@/types/platform.types';

async function requireVerifiedPlatformAdmin(): Promise<
  | { ok: true; admin: PlatformAdminContext; db: NonNullable<ReturnType<typeof createAdminClient>> }
  | { ok: false; error: string }
> {
  const admin = await getPlatformAdminContext();
  if (!admin) {
    return { ok: false, error: 'Unauthorized: Super Admin access required.' };
  }

  const rate = checkRateLimit(`super-admin:${admin.userId}`, 60, 60_000);
  if (!rate.allowed) {
    return {
      ok: false,
      error: `Too many admin requests. Please wait ${rate.retryAfterSec}s.`,
    };
  }

  const db = createAdminClient();
  if (!db) {
    return {
      ok: false,
      error: 'Server admin key is not configured on this environment.',
    };
  }

  return { ok: true, admin, db };
}

async function recordPlatformAudit(
  db: NonNullable<ReturnType<typeof createAdminClient>>,
  admin: PlatformAdminContext,
  entry: {
    action: string;
    targetType: string;
    targetId?: string | null;
    summary: string;
    metadata?: Json;
  }
) {
  try {
    await db.from('platform_audit_logs').insert({
      actor_user_id: admin.userId,
      actor_email: admin.email,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId ?? null,
      summary: entry.summary,
      metadata: entry.metadata ?? {},
    });
  } catch (err) {
    console.error('[MessMate SuperAdmin] failed to record audit log:', err);
  }
}

function revalidatePlatformPaths() {
  revalidatePath('/super-admin');
  revalidatePath('/', 'layout');
}

export async function updatePlatformSettingsAction(
  input: UpdatePlatformSettingsInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = updatePlatformSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid platform settings.',
    };
  }

  const d = parsed.data;
  const { error } = await auth.db.from('platform_settings').upsert(
    {
      id: true,
      site_name: d.siteName,
      maintenance_mode: d.maintenanceMode,
      maintenance_message: d.maintenanceMessage,
      announcement_enabled: d.announcementEnabled,
      announcement_text: d.announcementText,
      announcement_tone: d.announcementTone,
      allow_new_registrations: d.allowNewRegistrations,
      allow_house_creation: d.allowHouseCreation,
      allow_house_joins: d.allowHouseJoins,
      allow_receipt_uploads: d.allowReceiptUploads,
      allow_exports: d.allowExports,
      default_house_plan: d.defaultHousePlan,
      default_max_members_free: d.defaultMaxMembersFree,
      support_email: d.supportEmail,
      support_phone: d.supportPhone,
      updated_by: auth.admin.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'updatePlatformSettingsAction',
        error,
        'Could not save platform settings.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: 'platform.settings.updated',
    targetType: 'platform',
    targetId: 'global',
    summary: `Updated global site controls (maintenance=${d.maintenanceMode}, registrations=${d.allowNewRegistrations}, announcement=${d.announcementEnabled})`,
    metadata: {
      maintenanceMode: d.maintenanceMode,
      announcementEnabled: d.announcementEnabled,
      allowNewRegistrations: d.allowNewRegistrations,
      allowHouseCreation: d.allowHouseCreation,
      allowHouseJoins: d.allowHouseJoins,
      allowReceiptUploads: d.allowReceiptUploads,
      allowExports: d.allowExports,
      defaultHousePlan: d.defaultHousePlan,
      defaultMaxMembersFree: d.defaultMaxMembersFree,
    },
  });

  revalidatePlatformPaths();
  return { success: true, message: 'Website controls updated successfully.' };
}

export async function updateUserAccountControlAction(
  input: UpdateUserControlInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = updateUserControlSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid user control payload.',
    };
  }

  const d = parsed.data;
  if (d.userId === auth.admin.userId && d.isSuspended) {
    return {
      success: false,
      error: 'You cannot suspend your own Super Admin account.',
    };
  }

  // Prevent non-owner admins from suspending an Owner
  const { data: targetAdmin } = await auth.db
    .from('platform_admins')
    .select('role, is_active')
    .eq('user_id', d.userId)
    .maybeSingle();

  if (targetAdmin?.is_active && targetAdmin.role === 'owner' && !auth.admin.isOwner) {
    return {
      success: false,
      error: 'Only a Website Owner can modify another Owner account.',
    };
  }

  const now = new Date().toISOString();
  const { error } = await auth.db.from('user_account_controls').upsert(
    {
      user_id: d.userId,
      is_suspended: d.isSuspended,
      suspended_reason: d.isSuspended ? d.suspendedReason || null : null,
      suspended_at: d.isSuspended ? now : null,
      suspended_by: d.isSuspended ? auth.admin.userId : null,
      can_create_house: d.canCreateHouse,
      can_upload_receipts: d.canUploadReceipts,
      admin_notes: d.adminNotes || null,
      updated_at: now,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'updateUserAccountControlAction',
        error,
        'Could not update user controls.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: d.isSuspended ? 'user.suspended' : 'user.controls.updated',
    targetType: 'user',
    targetId: d.userId,
    summary: d.isSuspended
      ? `Suspended user account (${d.suspendedReason || 'No reason provided'})`
      : `Updated user permissions (createHouse=${d.canCreateHouse}, uploadReceipts=${d.canUploadReceipts})`,
    metadata: {
      isSuspended: d.isSuspended,
      canCreateHouse: d.canCreateHouse,
      canUploadReceipts: d.canUploadReceipts,
    },
  });

  revalidatePlatformPaths();
  return {
    success: true,
    message: d.isSuspended
      ? 'User account suspended.'
      : 'User permissions updated.',
  };
}

export async function updateUserProfileByAdminAction(
  input: UpdateUserProfileByAdminInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = updateUserProfileByAdminSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid user profile fields.',
    };
  }

  const d = parsed.data;
  const { error } = await auth.db
    .from('profiles')
    .update({
      full_name: d.fullName,
      phone: d.phone || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', d.userId);

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'updateUserProfileByAdminAction',
        error,
        'Failed to update user profile.'
      ),
    };
  }

  // Keep Supabase Auth metadata aligned cleanly
  await auth.db.auth.admin.updateUserById(d.userId, {
    user_metadata: {
      full_name: d.fullName,
      phone: d.phone || null,
    },
  });

  await recordPlatformAudit(auth.db, auth.admin, {
    action: 'user.profile.updated',
    targetType: 'user',
    targetId: d.userId,
    summary: `Updated profile details for user (${d.fullName})`,
  });

  revalidatePlatformPaths();
  return { success: true, message: 'User profile updated.' };
}

export async function setPlatformAdminRoleAction(
  input: SetPlatformAdminRoleInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  if (!auth.admin.isOwner) {
    return {
      success: false,
      error: 'Only a Website Owner can grant or revoke Super Admin roles.',
    };
  }

  const parsed = setPlatformAdminRoleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid role assignment.',
    };
  }

  const { userId, role, notes } = parsed.data;

  // Enforce Last-Owner safety so the website can never be left without an active Owner
  if (role !== 'owner') {
    const { data: activeOwners } = await auth.db
      .from('platform_admins')
      .select('user_id')
      .eq('role', 'owner')
      .eq('is_active', true);

    const otherOwners = (activeOwners ?? []).filter((o) => o.user_id !== userId);
    if (otherOwners.length === 0) {
      return {
        success: false,
        error:
          'Cannot demote or remove the last active Website Owner. Assign another Owner first.',
      };
    }
  }

  if (role === 'none') {
    const { error } = await auth.db
      .from('platform_admins')
      .update({
        is_active: false,
        notes: notes || 'Revoked by Website Owner',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (error) {
      return {
        success: false,
        error: handleSafeError(
          'setPlatformAdminRoleAction',
          error,
          'Could not revoke platform admin role.'
        ),
      };
    }

    await recordPlatformAudit(auth.db, auth.admin, {
      action: 'platform.admin.revoked',
      targetType: 'platform_admin',
      targetId: userId,
      summary: 'Revoked platform admin privileges',
    });

    revalidatePlatformPaths();
    return { success: true, message: 'Platform admin access revoked.' };
  }

  const { error } = await auth.db.from('platform_admins').upsert(
    {
      user_id: userId,
      role,
      is_active: true,
      granted_by: auth.admin.userId,
      notes: notes || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'setPlatformAdminRoleAction',
        error,
        'Could not update platform admin role.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: 'platform.admin.granted',
    targetType: 'platform_admin',
    targetId: userId,
    summary: `Assigned platform role: ${role}`,
    metadata: { role },
  });

  revalidatePlatformPaths();
  return { success: true, message: `Platform role updated to ${role}.` };
}

export async function updateHousePlatformControlAction(
  input: UpdateHouseControlInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = updateHouseControlSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid house control settings.',
    };
  }

  const d = parsed.data;
  const normalizedExpiresAt =
    d.expiresAt && d.expiresAt.length > 0 ? new Date(d.expiresAt).toISOString() : null;

  const { error } = await auth.db.from('house_platform_controls').upsert(
    {
      house_id: d.houseId,
      plan_slug: d.planSlug,
      subscription_status: d.isSuspended ? 'suspended' : d.subscriptionStatus,
      is_suspended: d.isSuspended,
      suspended_reason: d.isSuspended ? d.suspendedReason || null : null,
      max_members_override: d.maxMembersOverride ?? null,
      allow_exports_override: d.allowExportsOverride ?? null,
      allow_receipt_uploads_override: d.allowReceiptUploadsOverride ?? null,
      expires_at: normalizedExpiresAt,
      admin_notes: d.adminNotes || null,
      updated_by: auth.admin.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'house_id' }
  );

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'updateHousePlatformControlAction',
        error,
        'Could not update house controls.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: d.isSuspended ? 'house.suspended' : 'house.plan.updated',
    targetType: 'house',
    targetId: d.houseId,
    summary: `Updated house plan=${d.planSlug}, status=${d.subscriptionStatus}, suspended=${d.isSuspended}`,
    metadata: {
      planSlug: d.planSlug,
      subscriptionStatus: d.subscriptionStatus,
      isSuspended: d.isSuspended,
      maxMembersOverride: d.maxMembersOverride ?? null,
      allowExportsOverride: d.allowExportsOverride ?? null,
      allowReceiptUploadsOverride: d.allowReceiptUploadsOverride ?? null,
    },
  });

  revalidatePlatformPaths();
  return { success: true, message: 'House plan & controls updated.' };
}

export async function superAdminUpdateHouseMemberAction(
  input: SuperAdminMemberActionInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = superAdminMemberActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid member update.',
    };
  }

  const { memberId, houseId, role, status } = parsed.data;
  if (!role && !status) {
    return { success: false, error: 'Specify a role or status change.' };
  }

  // Protect house from losing its last active admin
  if (role === 'member' || status === 'inactive') {
    const { data: activeAdmins } = await auth.db
      .from('house_members')
      .select('id')
      .eq('house_id', houseId)
      .eq('role', 'admin')
      .eq('status', 'active');

    const remainingAdmins = (activeAdmins ?? []).filter((a) => a.id !== memberId);
    if (remainingAdmins.length === 0) {
      return {
        success: false,
        error:
          'This user is the last active House Admin in that house. Promote another member first.',
      };
    }
  }

  const now = new Date().toISOString();
  const patch: Database['public']['Tables']['house_members']['Update'] = {
    updated_at: now,
  };
  if (role) patch.role = role;
  if (status) {
    patch.status = status;
    patch.deactivated_at = status === 'inactive' ? now : null;
  }

  const { error } = await auth.db
    .from('house_members')
    .update(patch)
    .eq('id', memberId)
    .eq('house_id', houseId);

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'superAdminUpdateHouseMemberAction',
        error,
        'Could not update house member.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: 'house.member.updated',
    targetType: 'house_member',
    targetId: memberId,
    summary: `Updated house member (${role ? `role=${role}` : ''}${role && status ? ', ' : ''}${status ? `status=${status}` : ''})`,
    metadata: { houseId, memberId, role: role ?? null, status: status ?? null },
  });

  revalidatePlatformPaths();
  return { success: true, message: 'House member updated.' };
}

export async function superAdminRegenerateHouseInviteAction(
  houseId: string
): Promise<ActionResult<{ inviteCode: string }>> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  if (!isValidUuid(houseId)) {
    return { success: false, error: 'Invalid house ID.' };
  }

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  const newCode = `MESS-${suffix}`;

  const { error } = await auth.db
    .from('houses')
    .update({
      invite_code: newCode,
      updated_at: new Date().toISOString(),
    })
    .eq('id', houseId);

  if (error) {
    return {
      success: false,
      error: handleSafeError(
        'superAdminRegenerateHouseInviteAction',
        error,
        'Could not regenerate house invite code.'
      ),
    };
  }

  await recordPlatformAudit(auth.db, auth.admin, {
    action: 'house.invite.regenerated',
    targetType: 'house',
    targetId: houseId,
    summary: 'Regenerated house invite code from Owner Console',
  });

  revalidatePlatformPaths();
  return {
    success: true,
    data: { inviteCode: newCode },
    message: `New invite code generated: ${newCode}`,
  };
}

export async function superAdminReopenClosedPeriodAction(
  input: SuperAdminReopenPeriodInput
): Promise<ActionResult> {
  const auth = await requireVerifiedPlatformAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = superAdminReopenPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid period reopen input.',
    };
  }

  const { periodId, houseId, reason } = parsed.data;
  const now = new Date().toISOString();

  const { data: periodRow, error: updateErr } = await auth.db
    .from('monthly_periods')
    .update({
      status: 'open',
      reopened_at: now,
      reopened_by: auth.admin.userId,
      reopen_reason: `[Super Admin] ${reason}`,
      updated_at: now,
    })
    .eq('id', periodId)
    .eq('house_id', houseId)
    .eq('status', 'closed')
    .select('label')
    .maybeSingle();

  if (updateErr || !periodRow) {
    return {
      success: false,
      error: handleSafeError(
        'superAdminReopenClosedPeriodAction',
        updateErr,
        'Could not reopen period (it may already be open).'
      ),
    };
  }

  // Record in BOTH house audit log and immutable platform audit log
  await Promise.all([
    auth.db.from('audit_logs').insert({
      house_id: houseId,
      period_id: periodId,
      actor_user_id: auth.admin.userId,
      actor_name: `${auth.admin.fullName} (Platform Owner)`,
      action: 'period.reopened_by_super_admin',
      entity_type: 'monthly_period',
      entity_id: periodId,
      reason,
      new_data: { status: 'open', label: periodRow.label },
    }),
    recordPlatformAudit(auth.db, auth.admin, {
      action: 'house.period.reopened',
      targetType: 'period',
      targetId: periodId,
      summary: `Reopened closed period ${periodRow.label} (${reason})`,
      metadata: { houseId, periodId, label: periodRow.label, reason },
    }),
  ]);

  revalidatePlatformPaths();
  return {
    success: true,
    message: `Period "${periodRow.label}" reopened successfully.`,
  };
}
