import type { Database } from './database.types';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type HouseRow = Database['public']['Tables']['houses']['Row'];
export type HouseMemberRow = Database['public']['Tables']['house_members']['Row'];
export type MonthlyPeriodRow = Database['public']['Tables']['monthly_periods']['Row'];
export type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];

export interface AuthHouseContext {
  userId: string;
  userEmail: string;
  profile: ProfileRow;
  house: HouseRow;
  currentMember: HouseMemberRow;
  isAdmin: boolean;
}
