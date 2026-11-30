import type { Database } from './database.types';

export type CollectionRow = Database['public']['Tables']['collections']['Row'];

export interface CollectionWithRelations extends CollectionRow {
  member_name: string;
}

export interface MemberCollectionSummary {
  memberId: string;
  memberName: string;
  approvedAmount: number;
  pendingAmount: number;
  approvedCount: number;
  pendingCount: number;
}
