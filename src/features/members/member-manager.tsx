'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  KeyRound,
  Link2,
  Pencil,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AuthHouseContext, HouseMemberRow } from '@/types/member.types';
import {
  addMemberAction,
  assignMemberAccountAction,
  removeMemberAction,
  setMemberRoleAction,
  toggleMemberStatusAction,
  transferHouseAdminAction,
  updateMemberAction,
} from '@/actions/member.actions';
import { regenerateInviteCodeAction } from '@/actions/house.actions';
import { formatDisplayDate, getTodayISO } from '@/lib/date';
import { getInitials } from '@/lib/utils';
import { PageHeader } from '@/components/shared/page-header';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { MemberStatusBadge, RoleBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface MemberManagerProps {
  ctx: AuthHouseContext;
  members: HouseMemberRow[];
}

export function MemberManager({ ctx, members }: MemberManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const [inviteCode, setInviteCode] = useState(ctx.house.invite_code);

  // Add/Edit dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<HouseMemberRow | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [joinedAt, setJoinedAt] = useState('');

  // Assign login account dialog
  const [assignMember, setAssignMember] = useState<HouseMemberRow | null>(null);
  const [assignEmail, setAssignEmail] = useState('');

  // Admin Power Delegation / Transfer dialog
  const [powerTarget, setPowerTarget] = useState<HouseMemberRow | null>(null);

  // Confirmation dialog for transfer, revoke, or remove actions
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'transfer'; member: HouseMemberRow }
    | { kind: 'revoke'; member: HouseMemberRow }
    | { kind: 'remove'; member: HouseMemberRow }
    | null
  >(null);

  const activeCount = members.filter((m) => m.status === 'active').length;
  const linkedCount = members.filter((m) => Boolean(m.user_id)).length;
  const adminCount = members.filter(
    (m) => m.role === 'admin' && m.status === 'active'
  ).length;

  const openAddDialog = () => {
    setEditingMember(null);
    setDisplayName('');
    setEmail('');
    setPhone('');
    setRoomNumber('');
    setJoinedAt(getTodayISO());
    setFormOpen(true);
  };

  const openEditDialog = (m: HouseMemberRow) => {
    setEditingMember(m);
    setDisplayName(m.display_name);
    setEmail(m.email ?? '');
    setPhone(m.phone ?? '');
    setRoomNumber(m.room_number ?? '');
    setJoinedAt(m.joined_at);
    setFormOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = { displayName, email, phone, roomNumber, joinedAt };
      const res = editingMember
        ? await updateMemberAction(editingMember.id, payload)
        : await addMemberAction(payload);
      if (!res.success) {
        toast.error(res.error ?? 'Failed to save member');
        return;
      }
      toast.success(res.message ?? 'Saved');
      setFormOpen(false);
    });
  };

  const handleAssignAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignMember) return;
    startTransition(async () => {
      const res = await assignMemberAccountAction({
        memberId: assignMember.id,
        email: assignEmail,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to assign account');
        return;
      }
      toast.success(res.message ?? 'Login account updated');
      setAssignMember(null);
    });
  };

  const handleGrantAdmin = () => {
    if (!powerTarget) return;
    startTransition(async () => {
      const res = await setMemberRoleAction(powerTarget.id, 'admin');
      if (!res.success) {
        toast.error(res.error ?? 'Failed to grant admin power');
        return;
      }
      toast.success(res.message ?? 'Admin power granted');
      setPowerTarget(null);
    });
  };

  const handleTransferAdmin = () => {
    if (!powerTarget) return;
    const target = powerTarget;
    setPowerTarget(null);
    setConfirmAction({ kind: 'transfer', member: target });
  };

  const handleRevokeAdmin = (m: HouseMemberRow) => {
    setConfirmAction({ kind: 'revoke', member: m });
  };

  const handleToggleStatus = (m: HouseMemberRow) => {
    const next = m.status === 'active' ? 'inactive' : 'active';
    startTransition(async () => {
      const res = await toggleMemberStatusAction(m.id, next);
      if (!res.success) toast.error(res.error ?? 'Update failed');
      else toast.success(res.message ?? 'Status updated');
    });
  };

  const handleRemove = (m: HouseMemberRow) => {
    setConfirmAction({ kind: 'remove', member: m });
  };

  const executeConfirmedAction = () => {
    if (!confirmAction) return;
    const current = confirmAction;
    startTransition(async () => {
      if (current.kind === 'transfer') {
        const res = await transferHouseAdminAction(current.member.id);
        if (!res.success) toast.error(res.error ?? 'Failed to transfer admin power');
        else toast.success(res.message ?? 'Admin power transferred');
      } else if (current.kind === 'revoke') {
        const res = await setMemberRoleAction(current.member.id, 'member');
        if (!res.success) toast.error(res.error ?? 'Failed to revoke admin power');
        else toast.success(res.message ?? 'Admin power revoked');
      } else {
        const res = await removeMemberAction(current.member.id);
        if (!res.success) toast.error(res.error ?? 'Action failed');
        else toast.success(res.message ?? 'Member updated');
      }
      setConfirmAction(null);
    });
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    toast.success('House invite code copied');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerateInvite = () => {
    startTransition(async () => {
      const res = await regenerateInviteCodeAction();
      if (!res.success || !res.data) {
        toast.error(res.error ?? 'Failed to regenerate code');
        return;
      }
      setInviteCode(res.data.inviteCode);
      toast.success('New invite code generated');
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="House Members"
        description={`${activeCount} active member${activeCount === 1 ? '' : 's'} • ${adminCount} admin${adminCount === 1 ? '' : 's'} • ${linkedCount} linked login account${linkedCount === 1 ? '' : 's'}`}
        actions={
          ctx.isAdmin ? (
            <Button onClick={openAddDialog}>
              <UserPlus className="h-4 w-4" />
              Add Member
            </Button>
          ) : null
        }
      />

      {/* Admin-Only Invite Code Card OR Member Permission Info Card */}
      {ctx.isAdmin ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                Roommate Invite Code (Admin Only)
              </CardTitle>
              <CardDescription>
                Visible strictly to House Admins (never shown or sent to normal
                members). Share this code with new roommates—or add them by email via{' '}
                <strong>Add Member</strong>. Click Refresh anytime to invalidate an old
                code.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-lg border border-border bg-secondary px-3 py-2 font-mono text-xs sm:text-sm font-bold tracking-widest">
                {inviteCode}
              </code>
              <Button
                variant="outline"
                size="icon"
                onClick={handleCopyInvite}
                title="Copy code"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={isPending}
                onClick={handleRegenerateInvite}
                title="Generate new invite code"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
        </Card>
      ) : (
        <Card className="border-blue-200/70 bg-blue-50/40 dark:border-blue-900/50 dark:bg-blue-950/20">
          <CardContent className="p-4 flex items-start gap-3 text-sm">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">
                Normal Member Access (Read-Only House Controls)
              </p>
              <p className="text-xs text-muted-foreground">
                You can view all house records, update your own daily meals, and submit
                your own bazar expenses or payments for Admin approval. Member
                management, approvals, settings, and closing months are restricted to
                House Admins.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Member Directory Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Member Roster ({members.length})
          </CardTitle>
          <CardDescription>
            {ctx.isAdmin
              ? 'Use the shield icon to grant Admin power, transfer Admin role, or revoke Admin power from another member.'
              : 'All members in your bachelor house and their current roles.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Member Cards */}
          <div className="divide-y divide-border md:hidden">
            {members.map((m) => {
              const isSelf = m.id === ctx.currentMember.id;
              const canReceiveAdmin =
                m.role === 'member' && m.status === 'active' && Boolean(m.user_id);
              const canRevokeAdmin = m.role === 'admin' && !isSelf && adminCount > 1;
              return (
                <div key={m.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {getInitials(m.display_name)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">
                          {m.display_name}
                          {isSelf && (
                            <Badge variant="info" className="ml-1.5 text-[10px]">
                              You
                            </Badge>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {m.email || 'No email assigned'}
                        </p>
                      </div>
                    </div>
                    <MemberStatusBadge status={m.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <RoleBadge role={m.role} />
                    {m.user_id ? (
                      <Badge variant="positive">Login Linked</Badge>
                    ) : (
                      <Badge variant="warning">Pending Login</Badge>
                    )}
                    {m.room_number && (
                      <Badge variant="outline">Room {m.room_number}</Badge>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{m.phone || 'No phone'}</span>
                    <span>Joined {formatDisplayDate(m.joined_at)}</span>
                  </div>

                  {ctx.isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60">
                      {canReceiveAdmin && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          disabled={isPending}
                          onClick={() => setPowerTarget(m)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                          Admin Power
                        </Button>
                      )}
                      {canRevokeAdmin && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          disabled={isPending}
                          onClick={() => handleRevokeAdmin(m)}
                        >
                          <ShieldOff className="h-3.5 w-3.5 text-amber-600" />
                          Revoke Admin
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => openEditDialog(m)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => {
                          setAssignMember(m);
                          setAssignEmail(m.email ?? '');
                        }}
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        Email
                      </Button>
                      {m.role !== 'admin' && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs"
                            disabled={isPending}
                            onClick={() => handleToggleStatus(m)}
                          >
                            {m.status === 'active' ? (
                              <>
                                <UserMinus className="h-3.5 w-3.5 text-amber-600" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                Activate
                              </>
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-destructive"
                            disabled={isPending}
                            onClick={() => handleRemove(m)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tablet & Desktop Table */}
          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Account Status</TableHead>
                <TableHead>Room / Phone</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Status</TableHead>
                {ctx.isAdmin && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => {
                const isSelf = m.id === ctx.currentMember.id;
                const canReceiveAdmin =
                  m.role === 'member' && m.status === 'active' && Boolean(m.user_id);
                const canRevokeAdmin = m.role === 'admin' && !isSelf && adminCount > 1;

                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {getInitials(m.display_name)}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {m.display_name}
                            {isSelf && (
                              <Badge variant="info" className="ml-2 text-[10px]">
                                You
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {m.email || 'No email assigned'}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={m.role} />
                    </TableCell>
                    <TableCell>
                      {m.user_id ? (
                        <Badge variant="positive">Login Linked</Badge>
                      ) : (
                        <Badge variant="warning">Pending Login</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{m.room_number ? `Room ${m.room_number}` : '—'}</div>
                      <div>{m.phone || ''}</div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDisplayDate(m.joined_at)}
                    </TableCell>
                    <TableCell>
                      <MemberStatusBadge status={m.status} />
                    </TableCell>
                    {ctx.isAdmin && (
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {canReceiveAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isPending}
                              onClick={() => setPowerTarget(m)}
                              title="Give or Transfer Admin Power"
                            >
                              <ShieldCheck className="h-4 w-4 text-primary" />
                            </Button>
                          )}
                          {canRevokeAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isPending}
                              onClick={() => handleRevokeAdmin(m)}
                              title="Revoke Admin Power"
                            >
                              <ShieldOff className="h-4 w-4 text-amber-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditDialog(m)}
                            title="Edit member"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setAssignMember(m);
                              setAssignEmail(m.email ?? '');
                            }}
                            title="Assign login account email"
                          >
                            <Link2 className="h-4 w-4" />
                          </Button>
                          {m.role !== 'admin' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isPending}
                                onClick={() => handleToggleStatus(m)}
                                title={
                                  m.status === 'active'
                                    ? 'Deactivate member'
                                    : 'Reactivate member'
                                }
                              >
                                {m.status === 'active' ? (
                                  <UserMinus className="h-4 w-4 text-amber-600" />
                                ) : (
                                  <UserCheck className="h-4 w-4 text-emerald-600" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isPending}
                                onClick={() => handleRemove(m)}
                                title="Remove member"
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Grant or Transfer Admin Power Dialog */}
      <Dialog
        open={Boolean(powerTarget)}
        onOpenChange={(open) => !open && setPowerTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Give Admin Power to {powerTarget?.display_name}
            </DialogTitle>
            <DialogDescription>
              Choose whether to add <strong>{powerTarget?.display_name}</strong> as a
              Co-Admin or hand over House Admin control completely. All role changes are
              logged in Audit Logs.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="rounded-xl border border-border p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Option 1: Make Co-Admin</p>
                <Badge variant="info">Keep Your Admin Role</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Gives {powerTarget?.display_name} full House Admin permissions while you
                also remain an Admin. You can revoke their Admin power anytime.
              </p>
              <Button
                className="w-full"
                disabled={isPending}
                onClick={handleGrantAdmin}
              >
                {isPending ? (
                  <Spinner className="h-4 w-4"/>
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Grant Admin Power
              </Button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Option 2: Transfer Admin & Step Down</p>
                <Badge variant="warning">Hand Over</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Makes {powerTarget?.display_name} the House Admin and immediately changes
                your own account to a Normal Member.
              </p>
              <Button
                variant="outline"
                className="w-full"
                disabled={isPending}
                onClick={handleTransferAdmin}
              >
                {isPending ? (
                  <Spinner className="h-4 w-4"/>
                ) : (
                  <ArrowRightLeft className="h-4 w-4" />
                )}
                Transfer Admin Power & Step Down
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPowerTarget(null)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Member Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingMember ? 'Edit House Member' : 'Add New House Member'}
            </DialogTitle>
            <DialogDescription>
              Assign their email so their login account links automatically when they
              register or sign in.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMember} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mName">Full Name</Label>
              <Input
                id="mName"
                required
                placeholder="e.g. Tanvir Hasan"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mEmail">Login Account Email (Optional)</Label>
              <Input
                id="mEmail"
                type="email"
                placeholder="tanvir@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mRoom">Room Number</Label>
                <Input
                  id="mRoom"
                  placeholder="e.g. B-2"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mPhone">Phone</Label>
                <Input
                  id="mPhone"
                  placeholder="+880 1712-345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mJoined">Join Date</Label>
              <Input
                id="mJoined"
                type="date"
                value={joinedAt}
                onChange={(e) => setJoinedAt(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner className="h-4 w-4"/>}
                {editingMember ? 'Save Changes' : 'Add Member'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Login Account Dialog */}
      <Dialog
        open={Boolean(assignMember)}
        onOpenChange={(open) => !open && setAssignMember(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Member Login Account</DialogTitle>
            <DialogDescription>
              Link a MessMate user account to{' '}
              <strong>{assignMember?.display_name}</strong> by email address. If they
              haven&apos;t registered yet, their account links automatically upon signup.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignAccount} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="assignEmail">Account Email</Label>
              <Input
                id="assignEmail"
                type="email"
                placeholder="member@example.com"
                value={assignEmail}
                onChange={(e) => setAssignEmail(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignMember(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner className="h-4 w-4"/>}
                Assign Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Member Action Confirmation Dialog (Transfer Admin / Revoke Admin / Remove Member) */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={
          confirmAction?.kind === 'transfer'
            ? 'Transfer House Admin?'
            : confirmAction?.kind === 'revoke'
              ? 'Revoke Admin Power?'
              : 'Remove Member?'
        }
        description={
          confirmAction?.kind === 'transfer'
            ? `${confirmAction.member.display_name} will immediately become House Admin, and your account will switch to Normal Member.`
            : confirmAction?.kind === 'revoke'
              ? `${confirmAction.member.display_name} will lose admin privileges and return to a Normal Member role.`
              : `If ${confirmAction?.member.display_name ?? 'this member'} has historical meal or financial records, they will be safely deactivated instead of deleted to protect accounting integrity.`
        }
        details={
          confirmAction
            ? confirmAction.kind === 'transfer'
              ? [
                  {
                    label: 'New Admin',
                    value: confirmAction.member.display_name,
                    highlight: true,
                  },
                  { label: 'Your New Role', value: 'Normal Member' },
                ]
              : confirmAction.kind === 'revoke'
                ? [
                    {
                      label: 'Member',
                      value: confirmAction.member.display_name,
                      highlight: true,
                    },
                    { label: 'New Role', value: 'Normal Member' },
                  ]
                : [
                    {
                      label: 'Member',
                      value: confirmAction.member.display_name,
                      highlight: true,
                    },
                    {
                      label: 'Current Role',
                      value:
                        confirmAction.member.role === 'admin'
                          ? 'House Admin'
                          : 'Normal Member',
                    },
                  ]
            : undefined
        }
        confirmLabel={
          confirmAction?.kind === 'transfer'
            ? 'Transfer Admin'
            : confirmAction?.kind === 'revoke'
              ? 'Revoke Power'
              : 'Remove Member'
        }
        tone={confirmAction?.kind === 'remove' ? 'destructive' : 'warning'}
        icon={
          confirmAction?.kind === 'transfer' ? (
            <ArrowRightLeft className="h-5 w-5" />
          ) : confirmAction?.kind === 'revoke' ? (
            <ShieldOff className="h-5 w-5" />
          ) : (
            <Trash2 className="h-5 w-5" />
          )
        }
        loading={isPending}
        onConfirm={executeConfirmedAction}
      />
    </div>
  );
}
