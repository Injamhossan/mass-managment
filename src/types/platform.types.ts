import type {
  AnnouncementTone,
  Database,
  HouseSubscriptionStatus,
  Json,
  MemberRole,
  MemberStatus,
  PeriodStatus,
  PlatformAdminRole,
  PlatformPlanSlug,
} from './database.types';

export type PlatformAdminRow = Database['public']['Tables']['platform_admins']['Row'];
export type PlatformSettingsRow = Database['public']['Tables']['platform_settings']['Row'];
export type UserAccountControlRow =
  Database['public']['Tables']['user_account_controls']['Row'];
export type HousePlatformControlRow =
  Database['public']['Tables']['house_platform_controls']['Row'];
export type PlatformAuditLogRow =
  Database['public']['Tables']['platform_audit_logs']['Row'];

export interface PlatformAdminContext {
  userId: string;
  email: string;
  fullName: string;
  role: PlatformAdminRole;
  isOwner: boolean;
  hasHouseMembership: boolean;
}

export interface EffectivePlatformSettings {
  siteName: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementTone: AnnouncementTone;
  allowNewRegistrations: boolean;
  allowHouseCreation: boolean;
  allowHouseJoins: boolean;
  allowReceiptUploads: boolean;
  allowExports: boolean;
  defaultHousePlan: PlatformPlanSlug;
  defaultMaxMembersFree: number;
  supportEmail: string;
  supportPhone: string;
  updatedAt: string | null;
}

export interface PlatformUserMembershipSummary {
  memberId: string;
  houseId: string;
  houseName: string;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
}

export interface PlatformUserSummary {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  platformRole: PlatformAdminRole | null;
  isPlatformAdminActive: boolean;
  isSuspended: boolean;
  suspendedReason: string | null;
  suspendedAt: string | null;
  canCreateHouse: boolean;
  canUploadReceipts: boolean;
  adminNotes: string | null;
  memberships: PlatformUserMembershipSummary[];
}

export interface PlatformHousePeriodSummary {
  id: string;
  label: string;
  year: number;
  month: number;
  status: PeriodStatus;
}

export interface PlatformHouseSummary {
  id: string;
  name: string;
  address: string | null;
  currencyCode: string;
  currencySymbol: string;
  inviteCode: string;
  createdAt: string;
  ownerEmail: string | null;
  activeMemberCount: number;
  totalMemberCount: number;
  periodCount: number;
  approvedExpenseTotal: number;
  approvedCollectionTotal: number;
  pendingApprovalCount: number;
  planSlug: PlatformPlanSlug;
  subscriptionStatus: HouseSubscriptionStatus;
  isSuspended: boolean;
  suspendedReason: string | null;
  maxMembersOverride: number | null;
  allowExportsOverride: boolean | null;
  allowReceiptUploadsOverride: boolean | null;
  expiresAt: string | null;
  adminNotes: string | null;
  recentPeriods: PlatformHousePeriodSummary[];
}

export interface PlatformOverviewMetrics {
  totalUsers: number;
  totalHouses: number;
  totalActiveMembers: number;
  totalPeriods: number;
  totalExpensesVolume: number;
  totalCollectionsVolume: number;
  suspendedUsersCount: number;
  suspendedHousesCount: number;
  platformAdminsCount: number;
  planCounts: Record<PlatformPlanSlug, number>;
}

export interface PlatformHouseAuditLogItem {
  id: string;
  houseId: string;
  houseName: string;
  actorName: string | null;
  action: string;
  entityType: string;
  reason: string | null;
  oldData: Json | null;
  newData: Json | null;
  createdAt: string;
}

export interface SuperAdminDashboardData {
  admin: PlatformAdminContext;
  settings: EffectivePlatformSettings;
  metrics: PlatformOverviewMetrics;
  users: PlatformUserSummary[];
  houses: PlatformHouseSummary[];
  auditLogs: PlatformAuditLogRow[];
  houseAuditLogs: PlatformHouseAuditLogItem[];
}
