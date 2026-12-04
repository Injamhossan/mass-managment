import { z } from 'zod';

export const updatePlatformSettingsSchema = z.object({
  siteName: z
    .string()
    .trim()
    .min(2, 'Site name must be at least 2 characters')
    .max(60, 'Site name must be 60 characters or fewer'),
  maintenanceMode: z.boolean(),
  maintenanceMessage: z
    .string()
    .trim()
    .min(5, 'Maintenance message must be at least 5 characters')
    .max(300, 'Maintenance message must be 300 characters or fewer'),
  announcementEnabled: z.boolean(),
  announcementText: z
    .string()
    .trim()
    .max(240, 'Announcement text must be 240 characters or fewer'),
  announcementTone: z.enum(['info', 'warning', 'positive']),
  allowNewRegistrations: z.boolean(),
  allowHouseCreation: z.boolean(),
  allowHouseJoins: z.boolean(),
  allowReceiptUploads: z.boolean(),
  allowExports: z.boolean(),
  defaultHousePlan: z.enum(['free', 'pro', 'hostel']),
  defaultMaxMembersFree: z
    .number()
    .int()
    .min(1, 'Minimum 1 member')
    .max(500, 'Maximum 500 members'),
  supportEmail: z
    .string()
    .trim()
    .email('Enter a valid support email address')
    .max(120),
  supportPhone: z
    .string()
    .trim()
    .max(40, 'Phone number is too long'),
});

export type UpdatePlatformSettingsInput = z.infer<typeof updatePlatformSettingsSchema>;

export const updateUserControlSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
  isSuspended: z.boolean(),
  suspendedReason: z.string().trim().max(240).optional().nullable(),
  canCreateHouse: z.boolean(),
  canUploadReceipts: z.boolean(),
  adminNotes: z.string().trim().max(500).optional().nullable(),
});

export type UpdateUserControlInput = z.infer<typeof updateUserControlSchema>;

export const updateUserProfileByAdminSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
  fullName: z.string().trim().min(2, 'Full name is too short').max(80),
  phone: z.string().trim().max(30).optional().nullable(),
});

export type UpdateUserProfileByAdminInput = z.infer<
  typeof updateUserProfileByAdminSchema
>;

export const setPlatformAdminRoleSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
  role: z.enum(['owner', 'super_admin', 'support_admin', 'none']),
  notes: z.string().trim().max(240).optional().nullable(),
});

export type SetPlatformAdminRoleInput = z.infer<typeof setPlatformAdminRoleSchema>;

export const updateHouseControlSchema = z.object({
  houseId: z.string().uuid('Invalid house ID'),
  planSlug: z.enum(['free', 'pro', 'hostel']),
  subscriptionStatus: z.enum([
    'active',
    'trialing',
    'past_due',
    'suspended',
    'grandfathered',
  ]),
  isSuspended: z.boolean(),
  suspendedReason: z.string().trim().max(240).optional().nullable(),
  maxMembersOverride: z
    .number()
    .int()
    .min(1)
    .max(1000)
    .nullable()
    .optional(),
  allowExportsOverride: z.boolean().nullable().optional(),
  allowReceiptUploadsOverride: z.boolean().nullable().optional(),
  expiresAt: z.string().trim().max(40).nullable().optional(),
  adminNotes: z.string().trim().max(500).optional().nullable(),
});

export type UpdateHouseControlInput = z.infer<typeof updateHouseControlSchema>;

export const superAdminMemberActionSchema = z.object({
  memberId: z.string().uuid('Invalid member ID'),
  houseId: z.string().uuid('Invalid house ID'),
  role: z.enum(['admin', 'member']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export type SuperAdminMemberActionInput = z.infer<typeof superAdminMemberActionSchema>;

export const superAdminReopenPeriodSchema = z.object({
  periodId: z.string().uuid('Invalid period ID'),
  houseId: z.string().uuid('Invalid house ID'),
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear audit reason (min 5 characters)')
    .max(240),
});

export type SuperAdminReopenPeriodInput = z.infer<typeof superAdminReopenPeriodSchema>;
