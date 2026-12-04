'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  setPlatformAdminRoleAction,
  superAdminUpdateHouseMemberAction,
  updateUserAccountControlAction,
  updateUserProfileByAdminAction,
} from '@/actions/platform-admin.actions';
import { formatDisplayDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { PlatformAdminRole } from '@/types/database.types';
import type {
  PlatformAdminContext,
  PlatformUserSummary,
} from '@/types/platform.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Spinner } from '@/components/ui/spinner';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type UserFilter = 'all' | 'active' | 'suspended' | 'admins';

function PlatformRoleBadge({ role }: { role: PlatformAdminRole | null }) {
  if (!role) return null;
  if (role === 'owner') return <Badge variant="info">Website Owner</Badge>;
  if (role === 'super_admin') return <Badge variant="positive">Super Admin</Badge>;
  return <Badge variant="secondary">Support Admin</Badge>;
}

export function UsersControlPanel({
  admin,
  users,
}: {
  admin: PlatformAdminContext;
  users: PlatformUserSummary[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');

  // Selected user dialog state
  const [selectedUser, setSelectedUser] = useState<PlatformUserSummary | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSuspended, setEditSuspended] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [editCanCreateHouse, setEditCanCreateHouse] = useState(true);
  const [editCanUploadReceipts, setEditCanUploadReceipts] = useState(true);
  const [editNotes, setEditNotes] = useState('');
  const [editPlatformRole, setEditPlatformRole] = useState<
    PlatformAdminRole | 'none'
  >('none');

  const openUserModal = (user: PlatformUserSummary) => {
    setSelectedUser(user);
    setEditFullName(user.fullName);
    setEditPhone(user.phone ?? '');
    setEditSuspended(user.isSuspended);
    setEditReason(user.suspendedReason ?? '');
    setEditCanCreateHouse(user.canCreateHouse);
    setEditCanUploadReceipts(user.canUploadReceipts);
    setEditNotes(user.adminNotes ?? '');
    setEditPlatformRole(user.platformRole ?? 'none');
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && u.isSuspended) return false;
      if (filter === 'suspended' && !u.isSuspended) return false;
      if (filter === 'admins' && !u.isPlatformAdminActive) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        u.memberships.some((m) => m.houseName.toLowerCase().includes(q))
      );
    });
  }, [users, search, filter]);

  const handleSaveUserControls = () => {
    if (!selectedUser) return;
    startTransition(async () => {
      const profileChanged =
        editFullName.trim() !== selectedUser.fullName ||
        (editPhone.trim() || null) !== (selectedUser.phone ?? null);

      if (profileChanged) {
        const profRes = await updateUserProfileByAdminAction({
          userId: selectedUser.id,
          fullName: editFullName,
          phone: editPhone || null,
        });
        if (!profRes.success) {
          toast.error(profRes.error ?? 'Failed to update profile');
          return;
        }
      }

      const ctrlRes = await updateUserAccountControlAction({
        userId: selectedUser.id,
        isSuspended: editSuspended,
        suspendedReason: editReason || null,
        canCreateHouse: editCanCreateHouse,
        canUploadReceipts: editCanUploadReceipts,
        adminNotes: editNotes || null,
      });

      if (!ctrlRes.success) {
        toast.error(ctrlRes.error ?? 'Failed to update user controls');
        return;
      }

      const currentRole = selectedUser.platformRole ?? 'none';
      if (admin.isOwner && editPlatformRole !== currentRole) {
        const roleRes = await setPlatformAdminRoleAction({
          userId: selectedUser.id,
          role: editPlatformRole,
          notes: editNotes || null,
        });
        if (!roleRes.success) {
          toast.error(roleRes.error ?? 'Failed to update platform role');
          return;
        }
      }

      toast.success(`Saved controls for ${editFullName}`);
      setSelectedUser(null);
      router.refresh();
    });
  };

  const handleToggleMembership = (params: {
    memberId: string;
    houseId: string;
    role?: 'admin' | 'member';
    status?: 'active' | 'inactive';
  }) => {
    startTransition(async () => {
      const res = await superAdminUpdateHouseMemberAction(params);
      if (!res.success) {
        toast.error(res.error ?? 'Could not update house membership');
        return;
      }
      toast.success(res.message ?? 'House membership updated');
      setSelectedUser(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-3xl">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>All Registered Users ({users.length})</CardTitle>
            <CardDescription>
              Control account access, suspensions, per-user permissions, house roles, and
              platform admin privileges.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'suspended', label: 'Suspended' },
                { id: 'admins', label: 'Platform Admins' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer',
                  filter === f.id
                    ? 'bg-foreground text-background'
                    : 'bg-secondary text-muted-foreground hover:text-foreground'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, phone, or house..."
              className="pl-9"
            />
          </div>

          {filteredUsers.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No users match your current filter.
            </p>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-border/60 md:hidden">
                {filteredUsers.map((u) => (
                  <div key={u.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{u.fullName}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {u.email}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        <PlatformRoleBadge role={u.platformRole} />
                        {u.isSuspended ? (
                          <Badge variant="negative">Suspended</Badge>
                        ) : (
                          <Badge variant="positive">Active</Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {u.memberships.length === 0
                          ? 'No house joined'
                          : u.memberships
                              .map((m) => `${m.houseName} (${m.role})`)
                              .join(', ')}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openUserModal(u)}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Control
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Ledger Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-0">User</TableHead>
                      <TableHead>House Memberships</TableHead>
                      <TableHead>Permissions</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right pr-0">Manage</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="pl-0">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">
                                {u.fullName}
                              </span>
                              <PlatformRoleBadge role={u.platformRole} />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {u.email}
                              {u.phone ? ` · ${u.phone}` : ''}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          {u.memberships.length === 0 ? (
                            <span className="text-xs text-muted-foreground">
                              No house yet
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {u.memberships.map((m) => (
                                <Badge
                                  key={m.memberId}
                                  variant={
                                    m.status === 'inactive'
                                      ? 'outline'
                                      : m.role === 'admin'
                                        ? 'info'
                                        : 'secondary'
                                  }
                                >
                                  {m.houseName} · {m.role}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span className="block">
                            Houses: {u.canCreateHouse ? 'Allowed' : 'Blocked'}
                          </span>
                          <span className="block">
                            Receipts: {u.canUploadReceipts ? 'Allowed' : 'Blocked'}
                          </span>
                        </TableCell>
                        <TableCell>
                          {u.isSuspended ? (
                            <Badge variant="negative">Suspended</Badge>
                          ) : (
                            <Badge variant="positive">Active</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                          {formatDisplayDate(u.createdAt.slice(0, 10))}
                        </TableCell>
                        <TableCell className="text-right pr-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openUserModal(u)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Controls
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Manage User Dialog */}
      <Dialog
        open={Boolean(selectedUser)}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>User Control — {selectedUser?.fullName}</DialogTitle>
            <DialogDescription>{selectedUser?.email}</DialogDescription>
          </DialogHeader>

          {selectedUser && (
            <div className="space-y-5">
              {/* Profile Details */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="editFullName">Full Name</Label>
                  <Input
                    id="editFullName"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="editPhone">Phone</Label>
                  <Input
                    id="editPhone"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+880 1712-345678"
                  />
                </div>
              </div>

              {/* Account Status & Feature Permissions */}
              <div className="divide-y divide-border/60 rounded-2xl bg-secondary/50 px-4">
                <div className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Suspend User Account
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Immediately blocks dashboard and house mutations for this user
                    </p>
                  </div>
                  <Switch
                    checked={editSuspended}
                    disabled={selectedUser.id === admin.userId}
                    onCheckedChange={setEditSuspended}
                    aria-label="Suspend user account"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Allow Creating Houses
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Permits creating new mess workspaces on onboarding
                    </p>
                  </div>
                  <Switch
                    checked={editCanCreateHouse}
                    onCheckedChange={setEditCanCreateHouse}
                    aria-label="Allow creating houses"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Allow Receipt Uploads
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Permits uploading bazar &amp; payment proofs to private storage
                    </p>
                  </div>
                  <Switch
                    checked={editCanUploadReceipts}
                    onCheckedChange={setEditCanUploadReceipts}
                    aria-label="Allow receipt uploads"
                  />
                </div>
              </div>

              {editSuspended && (
                <div className="space-y-1.5">
                  <Label htmlFor="editSuspendReason">Suspension Reason (shown to user)</Label>
                  <Input
                    id="editSuspendReason"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g. Account flagged for verification. Contact support."
                  />
                </div>
              )}

              {/* Platform Admin Role Assignment (Owner Only) */}
              {admin.isOwner && (
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-primary" />
                    Platform Role (Owner Only)
                  </Label>
                  <Select
                    value={editPlatformRole}
                    onValueChange={(v) =>
                      setEditPlatformRole(v as PlatformAdminRole | 'none')
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Standard User (No platform access)</SelectItem>
                      <SelectItem value="support_admin">Support Admin</SelectItem>
                      <SelectItem value="super_admin">Super Admin</SelectItem>
                      <SelectItem value="owner">Website Owner</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Direct House Membership Rescue Controls */}
              {selectedUser.memberships.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    House Role Rescue Controls
                  </p>
                  <div className="space-y-2">
                    {selectedUser.memberships.map((m) => (
                      <div
                        key={m.memberId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-foreground">{m.houseName}</p>
                          <p className="text-muted-foreground">
                            Role: <strong>{m.role}</strong> · Status:{' '}
                            <strong>{m.status}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleMembership({
                                memberId: m.memberId,
                                houseId: m.houseId,
                                role: m.role === 'admin' ? 'member' : 'admin',
                              })
                            }
                          >
                            {m.role === 'admin' ? (
                              <>
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Make Member
                              </>
                            ) : (
                              <>
                                <Shield className="h-3.5 w-3.5" />
                                Make Admin
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleMembership({
                                memberId: m.memberId,
                                houseId: m.houseId,
                                status: m.status === 'active' ? 'inactive' : 'active',
                              })
                            }
                          >
                            {m.status === 'active' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="editAdminNotes">Internal Admin Notes</Label>
                <Textarea
                  id="editAdminNotes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Private notes visible only to Platform Admins..."
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelectedUser(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={handleSaveUserControls}
            >
              {isPending && <Spinner className="h-4 w-4" />}
              Save User Controls
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
