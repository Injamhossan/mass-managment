'use client';

import { useState, useTransition } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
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
  toggleMemberStatusAction,
  updateMemberAction,
} from '@/actions/member.actions';
import { regenerateInviteCodeAction } from '@/actions/house.actions';
import { formatDisplayDate, getTodayISO } from '@/lib/date';
import { getInitials } from '@/lib/utils';
import { PageHeader } from '@/components/shared/page-header';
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

  const activeCount = members.filter((m) => m.status === 'active').length;
  const linkedCount = members.filter((m) => Boolean(m.user_id)).length;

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

  const handleToggleStatus = (m: HouseMemberRow) => {
    const next = m.status === 'active' ? 'inactive' : 'active';
    startTransition(async () => {
      const res = await toggleMemberStatusAction(m.id, next);
      if (!res.success) toast.error(res.error ?? 'Update failed');
      else toast.success(res.message ?? 'Status updated');
    });
  };

  const handleRemove = (m: HouseMemberRow) => {
    if (
      !window.confirm(
        `Remove ${m.display_name}? If they have historical meal/financial records, they will be safely deactivated instead of deleted to protect accounting integrity.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await removeMemberAction(m.id);
      if (!res.success) toast.error(res.error ?? 'Action failed');
      else toast.success(res.message ?? 'Member updated');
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
        description={`${activeCount} active member${activeCount === 1 ? '' : 's'} • ${linkedCount} linked login account${linkedCount === 1 ? '' : 's'}`}
        actions={
          ctx.isAdmin ? (
            <Button onClick={openAddDialog}>
              <UserPlus className="h-4 w-4" />
              Add Member
            </Button>
          ) : null
        }
      />

      {/* House Invite Code Card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Roommate Invite Code
            </CardTitle>
            <CardDescription>
              Share this code with housemates so they can register and join{' '}
              <strong>{ctx.house.name}</strong> with their own MessMate login.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <code className="rounded-lg border border-border bg-secondary px-3.5 py-2 font-mono text-sm font-bold tracking-widest">
              {inviteCode}
            </code>
            <Button variant="outline" size="icon" onClick={handleCopyInvite} title="Copy code">
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
            {ctx.isAdmin && (
              <Button
                variant="outline"
                size="icon"
                disabled={isPending}
                onClick={handleRegenerateInvite}
                title="Generate new invite code"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Member Directory Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Member Roster ({members.length})
          </CardTitle>
          <CardDescription>
            Each house has strictly one primary House Admin. Members can view all house
            records and manage their own meals and submissions.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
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
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {getInitials(m.display_name)}
                      </div>
                      <div>
                        <p className="font-medium text-foreground">
                          {m.display_name}
                          {m.id === ctx.currentMember.id && (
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
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
                  placeholder="+60 11-2345 6789"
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
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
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
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Assign Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
