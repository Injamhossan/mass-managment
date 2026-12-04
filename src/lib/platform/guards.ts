import { cache } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, getConfiguredOwnerEmails } from '@/lib/supabase/admin';
import { getAuthHouseContext, getCurrentUser } from '@/lib/data/queries';
import type {
  EffectivePlatformSettings,
  HousePlatformControlRow,
  PlatformAdminContext,
  PlatformSettingsRow,
  UserAccountControlRow,
} from '@/types/platform.types';
import type { AuthHouseContext } from '@/types/member.types';

export const DEFAULT_PLATFORM_SETTINGS: EffectivePlatformSettings = {
  siteName: 'MessMate',
  maintenanceMode: false,
  maintenanceMessage:
    'MessMate is undergoing scheduled maintenance. Please check back shortly.',
  announcementEnabled: false,
  announcementText: '',
  announcementTone: 'info',
  allowNewRegistrations: true,
  allowHouseCreation: true,
  allowHouseJoins: true,
  allowReceiptUploads: true,
  allowExports: true,
  defaultHousePlan: 'free',
  defaultMaxMembersFree: 8,
  supportEmail: 'support@messmate.bd',
  supportPhone: '+880 1700-000000',
  updatedAt: null,
};

export function mapPlatformSettingsRow(
  row: PlatformSettingsRow | null | undefined
): EffectivePlatformSettings {
  if (!row) return DEFAULT_PLATFORM_SETTINGS;
  return {
    siteName: row.site_name || DEFAULT_PLATFORM_SETTINGS.siteName,
    maintenanceMode: Boolean(row.maintenance_mode),
    maintenanceMessage:
      row.maintenance_message || DEFAULT_PLATFORM_SETTINGS.maintenanceMessage,
    announcementEnabled: Boolean(row.announcement_enabled),
    announcementText: row.announcement_text ?? '',
    announcementTone: row.announcement_tone ?? 'info',
    allowNewRegistrations: row.allow_new_registrations ?? true,
    allowHouseCreation: row.allow_house_creation ?? true,
    allowHouseJoins: row.allow_house_joins ?? true,
    allowReceiptUploads: row.allow_receipt_uploads ?? true,
    allowExports: row.allow_exports ?? true,
    defaultHousePlan: row.default_house_plan ?? 'free',
    defaultMaxMembersFree: row.default_max_members_free ?? 8,
    supportEmail: row.support_email || DEFAULT_PLATFORM_SETTINGS.supportEmail,
    supportPhone: row.support_phone ?? DEFAULT_PLATFORM_SETTINGS.supportPhone,
    updatedAt: row.updated_at ?? null,
  };
}

export type PlatformAccessDecision =
  | { allowed: true }
  | {
      allowed: false;
      kind: 'maintenance' | 'user_suspended' | 'house_suspended';
      title: string;
      message: string;
      supportEmail: string;
    };

/**
 * Pure policy evaluator (unit-tested in Jest).
 * Website Owners / Super Admins ALWAYS bypass maintenance and suspensions so they
 * can never lock themselves out of controlling the platform.
 */
export function evaluateWorkspaceAccess(params: {
  settings: EffectivePlatformSettings;
  isPlatformAdmin: boolean;
  userControl: Pick<UserAccountControlRow, 'is_suspended' | 'suspended_reason'> | null;
  houseControl: Pick<HousePlatformControlRow, 'is_suspended' | 'suspended_reason'> | null;
}): PlatformAccessDecision {
  const { settings, isPlatformAdmin, userControl, houseControl } = params;

  if (isPlatformAdmin) {
    return { allowed: true };
  }

  if (settings.maintenanceMode) {
    return {
      allowed: false,
      kind: 'maintenance',
      title: `${settings.siteName} is under scheduled maintenance`,
      message: settings.maintenanceMessage,
      supportEmail: settings.supportEmail,
    };
  }

  if (userControl?.is_suspended) {
    return {
      allowed: false,
      kind: 'user_suspended',
      title: 'Your account has been suspended',
      message:
        userControl.suspended_reason?.trim() ||
        'Access to your MessMate account has been temporarily restricted by the site administrator.',
      supportEmail: settings.supportEmail,
    };
  }

  if (houseControl?.is_suspended) {
    return {
      allowed: false,
      kind: 'house_suspended',
      title: 'This house workspace is currently paused',
      message:
        houseControl.suspended_reason?.trim() ||
        'Your house workspace has been paused by the platform administrator. All historical accounting records remain safe.',
      supportEmail: settings.supportEmail,
    };
  }

  return { allowed: true };
}

/**
 * Pure feature toggle resolver combining global switch + per-house override + per-user permission.
 */
export function resolveFeaturePermission(params: {
  globalAllowed: boolean;
  houseOverride?: boolean | null;
  userAllowed?: boolean;
  isPlatformAdmin?: boolean;
}): boolean {
  if (params.isPlatformAdmin) return true;
  if (params.userAllowed === false) return false;
  if (params.houseOverride !== null && params.houseOverride !== undefined) {
    return params.houseOverride;
  }
  return params.globalAllowed;
}

/**
 * Cached read of global platform settings with graceful fallback if migration 007
 * has not been applied yet.
 */
export const getPlatformSettings = cache(
  async (): Promise<EffectivePlatformSettings> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('platform_settings')
        .select('*')
        .eq('id', true)
        .maybeSingle();

      if (error || !data) {
        return DEFAULT_PLATFORM_SETTINGS;
      }
      return mapPlatformSettingsRow(data);
    } catch {
      return DEFAULT_PLATFORM_SETTINGS;
    }
  }
);

/**
 * Checks if the currently signed-in user is an active Website Owner / Super Admin.
 * Supports automatic owner sync when the user's verified email is listed in
 * server-only PLATFORM_OWNER_EMAILS.
 */
export const getPlatformAdminContext = cache(
  async (): Promise<PlatformAdminContext | null> => {
    try {
      const user = await getCurrentUser();
      if (!user) return null;

      const userEmail = (user.email ?? '').toLowerCase();
      const supabase = await createClient();
      const adminClient = createAdminClient();
      const reader = adminClient ?? supabase;

      const [{ data: adminRow }, { data: profileData }, { data: memberData }] =
        await Promise.all([
          reader
            .from('platform_admins')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle(),
          reader
            .from('profiles')
            .select('full_name, email')
            .eq('id', user.id)
            .maybeSingle(),
          reader
            .from('house_members')
            .select('id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle(),
        ]);

      const fullName =
        profileData?.full_name ||
        (user.user_metadata?.full_name as string | undefined) ||
        userEmail.split('@')[0] ||
        'Owner';

      if (adminRow && adminRow.is_active) {
        return {
          userId: user.id,
          email: user.email ?? profileData?.email ?? '',
          fullName,
          role: adminRow.role,
          isOwner: adminRow.role === 'owner',
          hasHouseMembership: Boolean(memberData),
        };
      }

      // Auto-sync verified email listed in server-only PLATFORM_OWNER_EMAILS
      const configuredOwners = getConfiguredOwnerEmails();
      if (userEmail && configuredOwners.includes(userEmail)) {
        if (adminClient) {
          await adminClient.from('platform_admins').upsert(
            {
              user_id: user.id,
              role: 'owner',
              is_active: true,
              notes: 'Configured via PLATFORM_OWNER_EMAILS',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          );
        }
        return {
          userId: user.id,
          email: user.email ?? '',
          fullName,
          role: 'owner',
          isOwner: true,
          hasHouseMembership: Boolean(memberData),
        };
      }

      return null;
    } catch {
      return null;
    }
  }
);

export async function requirePlatformAdminContext(): Promise<PlatformAdminContext> {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/super-admin');
  }
  const admin = await getPlatformAdminContext();
  if (!admin) {
    redirect('/dashboard');
  }
  return admin;
}

export const getUserAccountControl = cache(
  async (userId: string): Promise<UserAccountControlRow | null> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('user_account_controls')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error || !data) return null;
      return data;
    } catch {
      return null;
    }
  }
);

export const getHousePlatformControl = cache(
  async (houseId: string): Promise<HousePlatformControlRow | null> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from('house_platform_controls')
        .select('*')
        .eq('house_id', houseId)
        .maybeSingle();

      if (error || !data) return null;
      return data;
    } catch {
      return null;
    }
  }
);

/**
 * Auth + house context for every mutating Server Action and Route Handler.
 *
 * Same as `getAuthHouseContext()` but ALSO enforces platform controls
 * (maintenance mode, suspended user, paused house). Returns `null` when the
 * caller is blocked, so existing `if (!ctx) return Unauthorized` guards deny
 * the request. Platform admins always bypass. The dashboard layout keeps using
 * `requireAuthHouseContext()` so blocked users still see a friendly notice.
 */
export const getActiveAuthHouseContext = cache(
  async (): Promise<AuthHouseContext | null> => {
    const ctx = await getAuthHouseContext();
    if (!ctx) return null;

    const [settings, platformAdmin, userControl, houseControl] = await Promise.all([
      getPlatformSettings(),
      getPlatformAdminContext(),
      getUserAccountControl(ctx.userId),
      getHousePlatformControl(ctx.house.id),
    ]);

    const decision = evaluateWorkspaceAccess({
      settings,
      isPlatformAdmin: Boolean(platformAdmin),
      userControl,
      houseControl,
    });

    return decision.allowed ? ctx : null;
  }
);
