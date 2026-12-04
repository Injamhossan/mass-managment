import {
  DEFAULT_PLATFORM_SETTINGS,
  evaluateWorkspaceAccess,
  resolveFeaturePermission,
} from '@/lib/platform/guards';
import { getSafeRedirectPath } from '@/lib/security/redirect';
import {
  setPlatformAdminRoleSchema,
  superAdminReopenPeriodSchema,
  updateHouseControlSchema,
  updatePlatformSettingsSchema,
  updateUserControlSchema,
} from '@/lib/validations/platform.schema';

const VALID_UUID = '00000000-0000-4000-8000-000000000001';

describe('Super Admin & Platform Control Guards', () => {
  test('allows regular user when platform, user, and house are active', () => {
    const decision = evaluateWorkspaceAccess({
      settings: DEFAULT_PLATFORM_SETTINGS,
      isPlatformAdmin: false,
      userControl: null,
      houseControl: null,
    });
    expect(decision).toEqual({ allowed: true });
  });

  test('blocks regular user during maintenance mode but NEVER blocks Super Admin', () => {
    const settings = {
      ...DEFAULT_PLATFORM_SETTINGS,
      maintenanceMode: true,
      maintenanceMessage: 'Database upgrade in progress.',
    };

    const regularDecision = evaluateWorkspaceAccess({
      settings,
      isPlatformAdmin: false,
      userControl: null,
      houseControl: null,
    });
    expect(regularDecision.allowed).toBe(false);
    if (!regularDecision.allowed) {
      expect(regularDecision.kind).toBe('maintenance');
      expect(regularDecision.message).toBe('Database upgrade in progress.');
    }

    const ownerDecision = evaluateWorkspaceAccess({
      settings,
      isPlatformAdmin: true,
      userControl: { is_suspended: true, suspended_reason: 'Test' },
      houseControl: { is_suspended: true, suspended_reason: 'Test' },
    });
    expect(ownerDecision).toEqual({ allowed: true });
  });

  test('blocks suspended user and suspended house with custom reasons', () => {
    const userBlocked = evaluateWorkspaceAccess({
      settings: DEFAULT_PLATFORM_SETTINGS,
      isPlatformAdmin: false,
      userControl: {
        is_suspended: true,
        suspended_reason: 'Account paused pending verification.',
      },
      houseControl: null,
    });
    expect(userBlocked.allowed).toBe(false);
    if (!userBlocked.allowed) {
      expect(userBlocked.kind).toBe('user_suspended');
      expect(userBlocked.message).toContain('verification');
    }

    const houseBlocked = evaluateWorkspaceAccess({
      settings: DEFAULT_PLATFORM_SETTINGS,
      isPlatformAdmin: false,
      userControl: null,
      houseControl: {
        is_suspended: true,
        suspended_reason: 'House subscription overdue.',
      },
    });
    expect(houseBlocked.allowed).toBe(false);
    if (!houseBlocked.allowed) {
      expect(houseBlocked.kind).toBe('house_suspended');
      expect(houseBlocked.message).toContain('overdue');
    }
  });

  test('resolveFeaturePermission applies precedence: platformAdmin > userBlock > houseOverride > global', () => {
    // Global disabled blocks standard user
    expect(
      resolveFeaturePermission({ globalAllowed: false })
    ).toBe(false);

    // House override can explicitly allow even when global is off
    expect(
      resolveFeaturePermission({ globalAllowed: false, houseOverride: true })
    ).toBe(true);

    // House override can explicitly block even when global is on
    expect(
      resolveFeaturePermission({ globalAllowed: true, houseOverride: false })
    ).toBe(false);

    // Explicit per-user block wins over house allow
    expect(
      resolveFeaturePermission({
        globalAllowed: true,
        houseOverride: true,
        userAllowed: false,
      })
    ).toBe(false);

    // Platform Admin always allowed
    expect(
      resolveFeaturePermission({
        globalAllowed: false,
        houseOverride: false,
        userAllowed: false,
        isPlatformAdmin: true,
      })
    ).toBe(true);
  });

  test('validates Super Admin Zod schemas strictly', () => {
    expect(
      updatePlatformSettingsSchema.safeParse({
        siteName: 'Hishably',
        maintenanceMode: false,
        maintenanceMessage: 'Scheduled upgrade underway.',
        announcementEnabled: true,
        announcementText: 'bKash receipts live!',
        announcementTone: 'positive',
        allowNewRegistrations: true,
        allowHouseCreation: true,
        allowHouseJoins: true,
        allowReceiptUploads: true,
        allowExports: true,
        defaultHousePlan: 'free',
        defaultMaxMembersFree: 8,
        supportEmail: 'owner@hishably.bd',
        supportPhone: '+880 1712-345678',
      }).success
    ).toBe(true);

    expect(
      updatePlatformSettingsSchema.safeParse({
        siteName: 'M',
        maintenanceMode: false,
        maintenanceMessage: 'ok',
        announcementEnabled: false,
        announcementText: '',
        announcementTone: 'info',
        allowNewRegistrations: true,
        allowHouseCreation: true,
        allowHouseJoins: true,
        allowReceiptUploads: true,
        allowExports: true,
        defaultHousePlan: 'free',
        defaultMaxMembersFree: 0,
        supportEmail: 'not-an-email',
        supportPhone: '',
      }).success
    ).toBe(false);

    expect(
      updateUserControlSchema.safeParse({
        userId: 'not-a-uuid',
        isSuspended: true,
        canCreateHouse: false,
        canUploadReceipts: false,
      }).success
    ).toBe(false);

    expect(
      updateHouseControlSchema.safeParse({
        houseId: VALID_UUID,
        planSlug: 'pro',
        subscriptionStatus: 'active',
        isSuspended: false,
        maxMembersOverride: 25,
        allowExportsOverride: true,
        allowReceiptUploadsOverride: null,
      }).success
    ).toBe(true);

    expect(
      setPlatformAdminRoleSchema.safeParse({
        userId: VALID_UUID,
        role: 'owner',
      }).success
    ).toBe(true);

    expect(
      superAdminReopenPeriodSchema.safeParse({
        periodId: VALID_UUID,
        houseId: VALID_UUID,
        reason: 'no',
      }).success
    ).toBe(false);
  });

  test('allowlists /super-admin post-login redirects while blocking open redirects', () => {
    expect(getSafeRedirectPath('/super-admin')).toBe('/super-admin');
    expect(getSafeRedirectPath('//evil.example/super-admin')).toBe('/dashboard');
    expect(getSafeRedirectPath('https://evil.example')).toBe('/dashboard');
  });
});
