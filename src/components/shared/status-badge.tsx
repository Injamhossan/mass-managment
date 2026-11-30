import { Badge } from '@/components/ui/badge';
import type {
  ApprovalStatus,
  MemberRole,
  MemberStatus,
  PeriodStatus,
  SettlementStatus,
} from '@/types/database.types';

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  if (status === 'approved') return <Badge variant="positive">Approved</Badge>;
  if (status === 'rejected') return <Badge variant="negative">Rejected</Badge>;
  return <Badge variant="warning">Pending Approval</Badge>;
}

export function SettlementBadge({ status }: { status: SettlementStatus }) {
  if (status === 'to_receive') return <Badge variant="positive">Will Receive</Badge>;
  if (status === 'to_pay') return <Badge variant="negative">Need to Pay</Badge>;
  return <Badge variant="secondary">Settled</Badge>;
}

export function PeriodStatusBadge({ status }: { status: PeriodStatus }) {
  if (status === 'open') return <Badge variant="positive">Open</Badge>;
  return <Badge variant="secondary">Closed</Badge>;
}

export function RoleBadge({ role }: { role: MemberRole }) {
  if (role === 'admin') return <Badge variant="info">House Admin</Badge>;
  return <Badge variant="secondary">Member</Badge>;
}

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  if (status === 'active') return <Badge variant="positive">Active</Badge>;
  return <Badge variant="outline">Inactive</Badge>;
}
