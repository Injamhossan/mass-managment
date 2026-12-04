'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Copy,
  KeyRound,
  LockOpen,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  superAdminRegenerateHouseInviteAction,
  superAdminReopenClosedPeriodAction,
  updateHousePlatformControlAction,
} from '@/actions/platform-admin.actions';
import { formatCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import type {
  HouseSubscriptionStatus,
  PlatformPlanSlug,
} from '@/types/database.types';
import type { PlatformHouseSummary } from '@/types/platform.types';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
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

type HouseFilter = 'all' | 'free' | 'pro' | 'hostel' | 'suspended';
type OverrideValue = 'inherit' | 'allow' | 'block';

function toOverrideValue(v: boolean | null): OverrideValue {
  if (v === true) return 'allow';
  if (v === false) return 'block';
  return 'inherit';
}

function fromOverrideValue(v: OverrideValue): boolean | null {
  if (v === 'allow') return true;
  if (v === 'block') return false;
  return null;
}

function PlanBadge({ plan }: { plan: PlatformPlanSlug }) {
  if (plan === 'hostel') return <Badge variant="info">Hostel</Badge>;
  if (plan === 'pro') return <Badge variant="positive">Pro Mess</Badge>;
  return <Badge variant="secondary">Starter Free</Badge>;
}

export function HousesControlPanel({
  houses,
}: {
  houses: PlatformHouseSummary[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HouseFilter>('all');

  const [selectedHouse, setSelectedHouse] = useState<PlatformHouseSummary | null>(null);
  const [planSlug, setPlanSlug] = useState<PlatformPlanSlug>('free');
  const [subStatus, setSubStatus] = useState<HouseSubscriptionStatus>('grandfathered');
  const [isSuspended, setIsSuspended] = useState(false);
  const [suspendedReason, setSuspendedReason] = useState('');
  const [maxMembersOverride, setMaxMembersOverride] = useState('');
  const [exportsOverride, setExportsOverride] = useState<OverrideValue>('inherit');
  const [receiptsOverride, setReceiptsOverride] = useState<OverrideValue>('inherit');
  const [expiresAt, setExpiresAt] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  // Invite regenerate & period reopen confirmation dialogs
  const [regenTarget, setRegenTarget] = useState<PlatformHouseSummary | null>(null);
  const [reopenTarget, setReopenTarget] = useState<{
    houseId: string;
    periodId: string;
    label: string;
  } | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const openHouseModal = (house: PlatformHouseSummary) => {
    setSelectedHouse(house);
    setPlanSlug(house.planSlug);
    setSubStatus(house.subscriptionStatus);
    setIsSuspended(house.isSuspended);
    setSuspendedReason(house.suspendedReason ?? '');
    setMaxMembersOverride(
      house.maxMembersOverride !== null ? String(house.maxMembersOverride) : ''
    );
    setExportsOverride(toOverrideValue(house.allowExportsOverride));
    setReceiptsOverride(toOverrideValue(house.allowReceiptUploadsOverride));
    setExpiresAt(house.expiresAt ? house.expiresAt.slice(0, 10) : '');
    setAdminNotes(house.adminNotes ?? '');
  };

  const filteredHouses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return houses.filter((h) => {
      if (filter === 'suspended' && !h.isSuspended) return false;
      if (
        (filter === 'free' || filter === 'pro' || filter === 'hostel') &&
        h.planSlug !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        (h.address ?? '').toLowerCase().includes(q) ||
        (h.ownerEmail ?? '').toLowerCase().includes(q) ||
        h.inviteCode.toLowerCase().includes(q)
      );
    });
  }, [houses, search, filter]);

  const handleSaveHouse = () => {
    if (!selectedHouse) return;
    const trimmedMax = maxMembersOverride.trim();
    let parsedMax: number | null = null;
    if (trimmedMax !== '') {
      const n = Number(trimmedMax);
      if (!Number.isInteger(n) || n < 1 || n > 1000) {
        toast.error('Max members override must be an integer between 1 and 1000.');
        return;
      }
      parsedMax = n;
    }

    startTransition(async () => {
      const res = await updateHousePlatformControlAction({
        houseId: selectedHouse.id,
        planSlug,
        subscriptionStatus: subStatus,
        isSuspended,
        suspendedReason: suspendedReason || null,
        maxMembersOverride: parsedMax,
        allowExportsOverride: fromOverrideValue(exportsOverride),
        allowReceiptUploadsOverride: fromOverrideValue(receiptsOverride),
        expiresAt: expiresAt.trim() || null,
        adminNotes: adminNotes || null,
      });

      if (!res.success) {
        toast.error(res.error ?? 'Failed to update house controls');
        return;
      }
      toast.success(res.message ?? 'House controls saved');
      setSelectedHouse(null);
      router.refresh();
    });
  };

  const handleRegenerateInvite = () => {
    if (!regenTarget) return;
    startTransition(async () => {
      const res = await superAdminRegenerateHouseInviteAction(regenTarget.id);
      if (!res.success) {
        toast.error(res.error ?? 'Could not regenerate invite code');
        return;
      }
      toast.success(res.message ?? 'Invite code regenerated');
      setRegenTarget(null);
      setSelectedHouse(null);
      router.refresh();
    });
  };

  const handleReopenPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget) return;
    startTransition(async () => {
      const res = await superAdminReopenClosedPeriodAction({
        houseId: reopenTarget.houseId,
        periodId: reopenTarget.periodId,
        reason: reopenReason,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Could not reopen period');
        return;
      }
      toast.success(res.message ?? 'Monthly period reopened');
      setReopenTarget(null);
      setReopenReason('');
      setSelectedHouse(null);
      router.refresh();
    });
  };

  const copyInviteCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied invite code ${code}`);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-3xl">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>All Mess Houses &amp; Plans ({houses.length})</CardTitle>
            <CardDescription>
              Assign SaaS plans, override quotas/features, pause workspaces, rotate invite
              codes, or rescue closed periods.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'free', label: 'Free' },
                { id: 'pro', label: 'Pro' },
                { id: 'hostel', label: 'Hostel' },
                { id: 'suspended', label: 'Paused' },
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
              placeholder="Search house name, address, creator email, or invite code..."
              className="pl-9"
            />
          </div>

          {filteredHouses.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No houses match your current filter.
            </p>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-border/60 md:hidden">
                {filteredHouses.map((h) => (
                  <div key={h.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{h.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {h.ownerEmail ?? 'Creator unknown'} · {h.activeMemberCount}{' '}
                          active members
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        <PlanBadge plan={h.planSlug} />
                        {h.isSuspended && <Badge variant="negative">Paused</Badge>}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground tabular-nums">
                        Exp: {formatCurrency(h.approvedExpenseTotal, h.currencySymbol)} ·
                        Col: {formatCurrency(h.approvedCollectionTotal, h.currencySymbol)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openHouseModal(h)}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Manage
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-0">House</TableHead>
                      <TableHead>Plan &amp; Status</TableHead>
                      <TableHead className="text-right">Members</TableHead>
                      <TableHead className="text-right">Approved Bazar</TableHead>
                      <TableHead className="text-right">Collections</TableHead>
                      <TableHead>Invite Code</TableHead>
                      <TableHead className="text-right pr-0">Controls</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredHouses.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="pl-0">
                          <p className="font-medium text-foreground">{h.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {h.ownerEmail ?? 'No creator email'} · {h.periodCount}{' '}
                            month(s)
                          </p>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <PlanBadge plan={h.planSlug} />
                            {h.isSuspended ? (
                              <Badge variant="negative">Paused</Badge>
                            ) : (
                              <Badge variant="outline">{h.subscriptionStatus}</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {h.activeMemberCount}
                          <span className="text-xs text-muted-foreground">
                            /{h.totalMemberCount}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(h.approvedExpenseTotal, h.currencySymbol)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(h.approvedCollectionTotal, h.currencySymbol)}
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => void copyInviteCode(h.inviteCode)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/70 px-2 py-1 font-mono text-xs text-foreground hover:bg-secondary cursor-pointer"
                            title="Copy invite code"
                          >
                            <span>{h.inviteCode}</span>
                            <Copy className="h-3 w-3 text-muted-foreground" />
                          </button>
                        </TableCell>
                        <TableCell className="text-right pr-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openHouseModal(h)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Manage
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

      {/* Manage House Dialog */}
      <Dialog
        open={Boolean(selectedHouse)}
        onOpenChange={(open) => {
          if (!open) setSelectedHouse(null);
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>House Control — {selectedHouse?.name}</DialogTitle>
            <DialogDescription>
              {selectedHouse?.address || 'Bangladesh Bachelor Mess'} ·{' '}
              {selectedHouse?.activeMemberCount} active member(s)
            </DialogDescription>
          </DialogHeader>

          {selectedHouse && (
            <div className="space-y-5">
              {/* Plan & Status */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>SaaS Plan</Label>
                  <Select
                    value={planSlug}
                    onValueChange={(v) => setPlanSlug(v as PlatformPlanSlug)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="free">Starter Free (৳0)</SelectItem>
                      <SelectItem value="pro">Pro Mess (৳299/mo)</SelectItem>
                      <SelectItem value="hostel">Hostel / Multi-Mess (৳799/mo)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Subscription Status</Label>
                  <Select
                    value={subStatus}
                    onValueChange={(v) => setSubStatus(v as HouseSubscriptionStatus)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="grandfathered">Grandfathered</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="trialing">Trialing</SelectItem>
                      <SelectItem value="past_due">Past Due</SelectItem>
                      <SelectItem value="suspended">Suspended</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Overrides */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="maxMembersOverride">Max Members Override</Label>
                  <Input
                    id="maxMembersOverride"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxMembersOverride}
                    onChange={(e) => setMaxMembersOverride(e.target.value)}
                    placeholder="Leave blank for plan default"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="expiresAt">Plan Expiry Date (Optional)</Label>
                  <Input
                    id="expiresAt"
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Report Exports Override</Label>
                  <Select
                    value={exportsOverride}
                    onValueChange={(v) => setExportsOverride(v as OverrideValue)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inherit">Inherit Global Switch</SelectItem>
                      <SelectItem value="allow">Force Allow</SelectItem>
                      <SelectItem value="block">Force Block</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Receipt Uploads Override</Label>
                  <Select
                    value={receiptsOverride}
                    onValueChange={(v) => setReceiptsOverride(v as OverrideValue)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inherit">Inherit Global Switch</SelectItem>
                      <SelectItem value="allow">Force Allow</SelectItem>
                      <SelectItem value="block">Force Block</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Pause House Workspace */}
              <div className="rounded-2xl bg-secondary/50 px-4 py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Pause / Suspend House Workspace</p>
                    <p className="text-xs text-muted-foreground">
                      Shows a paused notice to house members without deleting any records
                    </p>
                  </div>
                  <Switch
                    checked={isSuspended}
                    onCheckedChange={setIsSuspended}
                    aria-label="Suspend house workspace"
                  />
                </div>

                {isSuspended && (
                  <Input
                    value={suspendedReason}
                    onChange={(e) => setSuspendedReason(e.target.value)}
                    placeholder="Reason displayed to members of this house..."
                  />
                )}
              </div>

              {/* Owner Rescue Tools: Invite Code + Closed Periods */}
              <div className="rounded-2xl border border-border/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <KeyRound className="h-3.5 w-3.5 text-primary" />
                    <span className="text-muted-foreground">Invite Code:</span>
                    <code className="font-mono font-semibold text-foreground">
                      {selectedHouse.inviteCode}
                    </code>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRegenTarget(selectedHouse)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotate Code
                  </Button>
                </div>

                {selectedHouse.recentPeriods.some((p) => p.status === 'closed') && (
                  <div className="border-t border-border/60 pt-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Closed Monthly Periods (Owner Rescue Reopen)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedHouse.recentPeriods
                        .filter((p) => p.status === 'closed')
                        .map((p) => (
                          <Button
                            key={p.id}
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setReopenTarget({
                                houseId: selectedHouse.id,
                                periodId: p.id,
                                label: p.label,
                              })
                            }
                          >
                            <LockOpen className="h-3.5 w-3.5" />
                            Reopen {p.label}
                          </Button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="houseAdminNotes">Internal Admin Notes</Label>
                <Textarea
                  id="houseAdminNotes"
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Billing TrxID, custom plan notes, or support context..."
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelectedHouse(null)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={isPending} onClick={handleSaveHouse}>
              {isPending && <Spinner className="h-4 w-4" />}
              Save House Controls
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Invite Rotation */}
      <ConfirmDialog
        open={Boolean(regenTarget)}
        onOpenChange={(open) => {
          if (!open) setRegenTarget(null);
        }}
        title="Rotate House Invite Code?"
        description={`Generating a new code for "${regenTarget?.name ?? ''}" immediately invalidates the old invite code. Existing members are unaffected.`}
        confirmLabel="Rotate Invite Code"
        tone="warning"
        loading={isPending}
        onConfirm={handleRegenerateInvite}
      />

      {/* Reopen Closed Period Modal */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setReopenTarget(null);
            setReopenReason('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen Closed Period — {reopenTarget?.label}</DialogTitle>
            <DialogDescription>
              Reopening unlocks historical edits for this month and writes a permanent
              entry to both the house audit log and platform audit log.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenPeriod} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reopenReason">Mandatory Audit Reason</Label>
              <Textarea
                id="reopenReason"
                required
                minLength={5}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. House admin requested correction for missed electricity bill."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setReopenTarget(null);
                  setReopenReason('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner className="h-4 w-4" />}
                Reopen Period
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
