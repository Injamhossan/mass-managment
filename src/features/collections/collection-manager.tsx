'use client';

import { Spinner } from '@/components/ui/spinner';
import { useMemo, useState, useTransition } from 'react';
import {
  Check,
  Clock,
  Info,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { AuthHouseContext } from '@/types/member.types';
import type { CollectionWithRelations } from '@/types/collection.types';
import type { PaymentMethod } from '@/types/database.types';
import {
  createCollectionAction,
  decideCollectionApprovalAction,
  deleteCollectionAction,
  updateCollectionAction,
} from '@/actions/collection.actions';
import { clampDateToPeriod, formatDisplayDate } from '@/lib/date';
import { formatCurrency } from '@/lib/currency';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@/lib/utils';
import { PageHeader, PeriodLockBanner } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import {
  ApprovalBadge,
  SettlementBadge,
} from '@/components/shared/status-badge';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import {
  ReceiptPreviewDialog,
  ReceiptUploadField,
  useReceiptPreview,
} from '@/components/shared/receipt-upload';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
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

interface CollectionManagerProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
  defaultDate: string;
}

export function CollectionManager({
  ctx,
  dataset,
  defaultDate,
}: CollectionManagerProps) {
  const { period, members, collections, accounting } = dataset;
  const isClosed = period.status === 'closed';
  const sym = ctx.house.currency_symbol;
  const activeMembers = members.filter((m) => m.status === 'active');

  const [isPending, startTransition] = useTransition();

  // Filters
  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Form dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CollectionWithRelations | null>(null);
  const [memberId, setMemberId] = useState(ctx.currentMember.id);
  const [amount, setAmount] = useState('');
  const [collectionDate, setCollectionDate] = useState(() =>
    clampDateToPeriod(defaultDate, period)
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [note, setNote] = useState('');
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  // Reject, Delete & Receipt Preview dialogs
  const [rejectTarget, setRejectTarget] = useState<CollectionWithRelations | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CollectionWithRelations | null>(null);
  const {
    preview: receiptPreview,
    openReceipt: openReceiptPreview,
    closeReceipt: closeReceiptPreview,
  } = useReceiptPreview();

  const pendingCollections = useMemo(
    () => collections.filter((c) => c.status === 'pending'),
    [collections]
  );

  const filteredCollections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return collections.filter((c) => {
      if (memberFilter !== 'all' && c.member_id !== memberFilter) return false;
      if (methodFilter !== 'all' && c.payment_method !== methodFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.member_name.toLowerCase().includes(q) &&
        !(c.transaction_ref ?? '').toLowerCase().includes(q) &&
        !(c.note ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [collections, search, memberFilter, methodFilter, statusFilter]);

  const openAddDialog = () => {
    setEditing(null);
    setMemberId(ctx.currentMember.id);
    setAmount('');
    setCollectionDate(clampDateToPeriod(defaultDate, period));
    setPaymentMethod('cash');
    setTransactionRef('');
    setNote('');
    setReceiptPath(null);
    setFormOpen(true);
  };

  const openEditDialog = (col: CollectionWithRelations) => {
    setEditing(col);
    setMemberId(col.member_id);
    setAmount(String(col.amount));
    setCollectionDate(col.collection_date);
    setPaymentMethod(col.payment_method);
    setTransactionRef(col.transaction_ref ?? '');
    setNote(col.note ?? '');
    setReceiptPath(col.receipt_url ?? null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = {
        periodId: period.id,
        memberId: ctx.isAdmin ? memberId : ctx.currentMember.id,
        amount: Number(amount),
        collectionDate,
        paymentMethod,
        transactionRef,
        note,
        receiptUrl: receiptPath,
      };
      const res = editing
        ? await updateCollectionAction(editing.id, payload)
        : await createCollectionAction(payload);
      if (!res.success) {
        toast.error(res.error ?? 'Failed to save payment');
        return;
      }
      toast.success(res.message ?? 'Payment saved');
      setFormOpen(false);
    });
  };

  const handleApprove = (id: string) => {
    startTransition(async () => {
      const res = await decideCollectionApprovalAction({ id, status: 'approved' });
      if (!res.success) toast.error(res.error ?? 'Approval failed');
      else toast.success(res.message ?? 'Collection approved');
    });
  };

  const handleReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    startTransition(async () => {
      const res = await decideCollectionApprovalAction({
        id: rejectTarget.id,
        status: 'rejected',
        reason: rejectReason,
      });
      if (!res.success) toast.error(res.error ?? 'Rejection failed');
      else {
        toast.success('Collection rejected');
        setRejectTarget(null);
        setRejectReason('');
      }
    });
  };

  const handleDelete = (col: CollectionWithRelations) => {
    setDeleteTarget(col);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    startTransition(async () => {
      const res = await deleteCollectionAction(targetId);
      if (!res.success) toast.error(res.error ?? 'Delete failed');
      else toast.success('Collection deleted');
      setDeleteTarget(null);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Money Collections – ${period.label}`}
        description="Track member deposits into the house fund via Cash, bKash, Nagad, Rocket, Bank Transfer, or Other — with optional payment screenshots."
        actions={
          !isClosed ? (
            <Button onClick={openAddDialog}>
              <Plus className="h-4 w-4" />
              {ctx.isAdmin ? 'Record Collection' : 'Submit My Payment'}
            </Button>
          ) : null
        }
      />

      {isClosed && (
        <PeriodLockBanner periodLabel={period.label} isAdmin={ctx.isAdmin} />
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200/70 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <p>
          <strong>Accounting Rule:</strong> Member-submitted payments remain in{' '}
          <em>Pending Approval</em> and only update financial balances and the common
          house fund after confirmation by the House Admin.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Approved Collected"
          value={formatCurrency(accounting.totalApprovedContributions, sym)}
          subtitle={`Deposited to house fund in ${period.label}`}
          icon={<Wallet className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Pending Collections"
          value={formatCurrency(accounting.pendingCollectionsAmount, sym)}
          subtitle={`${accounting.pendingCollectionsCount} submission(s) awaiting confirmation`}
          icon={<Clock className="h-4 w-4" />}
          tone={accounting.pendingCollectionsCount > 0 ? 'warning' : 'default'}
        />
        <StatCard
          title="Remaining Common Fund Cash"
          value={formatCurrency(accounting.remainingCommonFundBalance, sym)}
          subtitle={`After ${formatCurrency(accounting.commonFundExpenses, sym)} common-fund spending`}
          icon={<Landmark className="h-4 w-4" />}
          tone={
            accounting.remainingCommonFundBalanceNumber >= 0 ? 'positive' : 'negative'
          }
        />
      </div>

      {/* Pending Approval Queue */}
      {pendingCollections.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-900/60">
          <CardHeader>
            <CardTitle className="text-amber-800 dark:text-amber-300">
              Pending Payment Approvals ({pendingCollections.length})
            </CardTitle>
            <CardDescription>
              Verify transaction reference or cash receipt before approving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingCollections.map((col) => (
              <div
                key={col.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{col.member_name}</span>
                    <Badge variant="outline">
                      {PAYMENT_METHOD_LABELS[col.payment_method]}
                    </Badge>
                    {col.transaction_ref && (
                      <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                        Ref: {col.transaction_ref}
                      </code>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(col.collection_date)}
                    {col.note ? ` • ${col.note}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-2 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(col.amount, sym)}
                  </span>
                  {col.receipt_url && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openReceiptPreview(
                          col.receipt_url!,
                          `Payment Receipt — ${col.member_name}`
                        )
                      }
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Receipt
                    </Button>
                  )}
                  {ctx.isAdmin && !isClosed && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDialog(col)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="positive"
                        disabled={isPending}
                        onClick={() => handleApprove(col.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => setRejectTarget(col)}
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Member-Wise Collection Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Member-Wise Collection Status</CardTitle>
          <CardDescription>
            Approved deposits, pending submissions, and current balance standing for{' '}
            {period.label}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Cards */}
          <div className="divide-y divide-border md:hidden">
            {accounting.members.map((m) => (
              <div key={m.memberId} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{m.memberName}</p>
                    <div className="mt-1">
                      <SettlementBadge status={m.settlementStatus} />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-muted-foreground">Net Balance</p>
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        m.netBalanceNumber > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : m.netBalanceNumber < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {formatCurrency(m.netBalance, sym, { signed: true })}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-secondary/40 p-2.5 text-xs tabular-nums">
                  <div>
                    <p className="text-[10px] text-muted-foreground">Approved Paid</p>
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(m.approvedContributions, sym)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Pending</p>
                    <p className="font-medium text-amber-600">
                      {m.pendingContributionsNumber > 0
                        ? formatCurrency(m.pendingContributions, sym)
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Personal Bazar</p>
                    <p className="font-medium">
                      {formatCurrency(m.personalExpensesPaid, sym)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Allocated Cost</p>
                    <p className="font-medium">
                      {formatCurrency(m.totalAllocatedCost, sym)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet & Desktop Table */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead className="text-right">Approved Paid</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Personal Bazar</TableHead>
                  <TableHead className="text-right">Allocated Cost</TableHead>
                  <TableHead className="text-right">Net Balance</TableHead>
                  <TableHead className="text-right">Payment Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounting.members.map((m) => (
                  <TableRow key={m.memberId}>
                    <TableCell className="font-medium">{m.memberName}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(m.approvedContributions, sym)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-amber-600">
                      {m.pendingContributionsNumber > 0
                        ? formatCurrency(m.pendingContributions, sym)
                        : '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.personalExpensesPaid, sym)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(m.totalAllocatedCost, sym)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-bold tabular-nums ${
                        m.netBalanceNumber > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : m.netBalanceNumber < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {formatCurrency(m.netBalance, sym, { signed: true })}
                    </TableCell>
                    <TableCell className="text-right">
                      <SettlementBadge status={m.settlementStatus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Collection History Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Collection History ({filteredCollections.length})</CardTitle>
              <CardDescription>All money deposits recorded in {period.label}</CardDescription>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search member or ref..."
                  className="pl-8 w-full lg:w-[180px]"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={memberFilter} onValueChange={setMemberFilter}>
                <SelectTrigger className="w-full lg:w-[145px]">
                  <SelectValue placeholder="Member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Members</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={methodFilter} onValueChange={setMethodFilter}>
                <SelectTrigger className="w-full lg:w-[140px]">
                  <SelectValue placeholder="Method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Methods</SelectItem>
                  {PAYMENT_METHODS.map((pm) => (
                    <SelectItem key={pm.value} value={pm.value}>
                      {pm.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full lg:w-[125px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Collection History Cards */}
          <div className="divide-y divide-border md:hidden">
            {filteredCollections.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No collections recorded yet.
              </p>
            ) : (
              filteredCollections.map((col) => {
                const canModify =
                  !isClosed &&
                  (ctx.isAdmin ||
                    (col.recorded_by === ctx.userId && col.status === 'pending'));
                return (
                  <div key={col.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm">{col.member_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDisplayDate(col.collection_date)}
                        </p>
                      </div>
                      <p className="font-bold text-sm tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        {formatCurrency(col.amount, sym)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ApprovalBadge status={col.status} />
                      <Badge variant="outline">
                        {PAYMENT_METHOD_LABELS[col.payment_method]}
                      </Badge>
                      {col.transaction_ref && (
                        <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                          Ref: {col.transaction_ref}
                        </code>
                      )}
                    </div>
                    {col.note && (
                      <p className="text-xs text-muted-foreground">{col.note}</p>
                    )}
                    {col.rejection_reason && (
                      <p className="text-xs text-destructive">
                        Rejected: {col.rejection_reason}
                      </p>
                    )}
                    {(canModify || col.receipt_url) && (
                      <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                        {col.receipt_url && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() =>
                              openReceiptPreview(
                                col.receipt_url!,
                                `Payment Receipt — ${col.member_name}`
                              )
                            }
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Receipt
                          </Button>
                        )}
                        {canModify && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => openEditDialog(col)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs text-destructive"
                              disabled={isPending}
                              onClick={() => handleDelete(col)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table */}
          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Payment Method</TableHead>
                <TableHead>Reference / Note</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Receipt / Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCollections.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No collections recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                filteredCollections.map((col) => {
                  const canModify =
                    !isClosed &&
                    (ctx.isAdmin ||
                      (col.recorded_by === ctx.userId && col.status === 'pending'));
                  return (
                    <TableRow key={col.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDisplayDate(col.collection_date)}
                      </TableCell>
                      <TableCell className="font-medium">{col.member_name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {PAYMENT_METHOD_LABELS[col.payment_method]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {col.transaction_ref && (
                          <div className="font-mono text-foreground">
                            Ref: {col.transaction_ref}
                          </div>
                        )}
                        <div>{col.note || (col.transaction_ref ? '' : '—')}</div>
                        {col.rejection_reason && (
                          <div className="text-destructive">
                            Rejected: {col.rejection_reason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <ApprovalBadge status={col.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(col.amount, sym)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {col.receipt_url && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                openReceiptPreview(
                                  col.receipt_url!,
                                  `Payment Receipt — ${col.member_name}`
                                )
                              }
                              title="View payment receipt"
                            >
                              <Receipt className="h-4 w-4 text-primary" />
                            </Button>
                          )}
                          {canModify && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditDialog(col)}
                                title="Edit collection"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isPending}
                                onClick={() => handleDelete(col)}
                                title="Delete collection"
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Payment Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing
                ? 'Edit Payment Collection'
                : ctx.isAdmin
                  ? 'Record Member Payment'
                  : 'Submit Your Payment'}
            </DialogTitle>
            <DialogDescription>
              {ctx.isAdmin
                ? 'Collections recorded by House Admin are immediately approved.'
                : 'Your submission will be credited after the House Admin confirms receipt.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Member</Label>
              <Select
                value={memberId}
                onValueChange={setMemberId}
                disabled={!ctx.isAdmin}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activeMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="colAmt">Amount ({sym})</Label>
                <Input
                  id="colAmt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="colDate">Collection Date</Label>
                <Input
                  id="colDate"
                  type="date"
                  required
                  min={period.start_date}
                  max={period.end_date}
                  value={collectionDate}
                  onChange={(e) => setCollectionDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((pm) => (
                      <SelectItem key={pm.value} value={pm.value}>
                        {pm.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="colRef">Transaction ID / Ref (Optional)</Label>
                <Input
                  id="colRef"
                  placeholder="e.g. TrxID 9K82A7B1C"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="colNote">Note (Optional)</Label>
              <Textarea
                id="colNote"
                rows={2}
                placeholder="e.g. Advance meal deposit for this month"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <ReceiptUploadField
              id="colReceipt"
              label="Payment Screenshot / Slip (Optional, max 8 MB)"
              periodId={period.id}
              kind="collections"
              value={receiptPath}
              onChange={setReceiptPath}
              onUploadingChange={setUploadingReceipt}
              onPreviewPath={(p) => openReceiptPreview(p, 'Payment Receipt')}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || uploadingReceipt}>
                {isPending && <Spinner className="h-4 w-4"/>}
                {editing ? 'Save Changes' : ctx.isAdmin ? 'Record & Approve' : 'Submit Payment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Collection Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Payment Submission</DialogTitle>
            <DialogDescription>
              Explain why this payment from{' '}
              <strong>{rejectTarget?.member_name}</strong> is being rejected.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReject} className="space-y-4">
            <Textarea
              required
              placeholder="e.g. Transfer not yet received in bank account"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={isPending}>
                Confirm Rejection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Receipt Lightbox */}
      <ReceiptPreviewDialog
        preview={receiptPreview}
        onClose={closeReceiptPreview}
      />

      {/* Delete Payment Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Payment?"
        description="This deposit record will be permanently removed and member balances will recalculate immediately."
        details={
          deleteTarget
            ? [
                { label: 'Member', value: deleteTarget.member_name },
                {
                  label: 'Amount',
                  value: formatCurrency(deleteTarget.amount, sym),
                  highlight: true,
                },
                {
                  label: 'Date',
                  value: formatDisplayDate(deleteTarget.collection_date),
                },
                {
                  label: 'Method',
                  value: PAYMENT_METHOD_LABELS[deleteTarget.payment_method],
                },
              ]
            : undefined
        }
        confirmLabel="Delete Payment"
        tone="destructive"
        loading={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
