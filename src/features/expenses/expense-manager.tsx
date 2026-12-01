'use client';

import { Spinner } from '@/components/ui/spinner';
import { useMemo, useState, useTransition } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShoppingBasket,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { AuthHouseContext } from '@/types/member.types';
import type { ExpenseWithRelations } from '@/types/expense.types';
import type { PaymentMethod, PaymentSource } from '@/types/database.types';
import {
  createExpenseAction,
  decideExpenseApprovalAction,
  deleteExpenseAction,
  updateExpenseAction,
} from '@/actions/expense.actions';
import { createClient } from '@/lib/supabase/client';
import { clampDateToPeriod, formatDisplayDate } from '@/lib/date';
import { formatCurrency } from '@/lib/currency';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '@/lib/utils';
import { PageHeader, PeriodLockBanner } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { ApprovalBadge } from '@/components/shared/status-badge';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CategoryBreakdownChart } from '@/components/charts/financial-charts';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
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

interface ExpenseManagerProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
  defaultDate: string;
}

export function ExpenseManager({ ctx, dataset, defaultDate }: ExpenseManagerProps) {
  const {
    period,
    members,
    categories,
    expenses,
    accounting,
    categorySummary,
    groceryContributors,
  } = dataset;

  const isClosed = period.status === 'closed';
  const sym = ctx.house.currency_symbol;
  const activeMembers = members.filter((m) => m.status === 'active');

  const [isPending, startTransition] = useTransition();
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add / Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseWithRelations | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [purchaseDate, setPurchaseDate] = useState(() =>
    clampDateToPeriod(defaultDate, period)
  );
  const [purchasedByMemberId, setPurchasedByMemberId] = useState(ctx.currentMember.id);
  const [paymentSource, setPaymentSource] = useState<PaymentSource>('common_fund');
  const [paidByMemberId, setPaidByMemberId] = useState<string>(ctx.currentMember.id);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [isMealRelated, setIsMealRelated] = useState(true);
  const [description, setDescription] = useState('');
  const [receiptPath, setReceiptPath] = useState<string | null>(null);

  // Reject & Delete dialogs
  const [rejectTarget, setRejectTarget] = useState<ExpenseWithRelations | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ExpenseWithRelations | null>(null);

  // Receipt preview dialog
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const pendingExpenses = useMemo(
    () => expenses.filter((e) => e.status === 'pending'),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category_id !== categoryFilter) return false;
      if (sourceFilter !== 'all' && e.payment_source !== sourceFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (
        q &&
        !e.title.toLowerCase().includes(q) &&
        !e.category_name.toLowerCase().includes(q) &&
        !e.purchased_by_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [expenses, search, categoryFilter, sourceFilter, statusFilter]);

  const openAddDialog = () => {
    const defaultCat = categories[0];
    setEditing(null);
    setTitle('');
    setAmount('');
    setCategoryId(defaultCat?.id ?? '');
    setIsMealRelated(defaultCat?.is_meal_related ?? true);
    setPurchaseDate(clampDateToPeriod(defaultDate, period));
    setPurchasedByMemberId(ctx.currentMember.id);
    setPaymentSource(ctx.isAdmin ? 'common_fund' : 'personal');
    setPaidByMemberId(ctx.currentMember.id);
    setPaymentMethod('cash');
    setDescription('');
    setReceiptPath(null);
    setFormOpen(true);
  };

  const openEditDialog = (exp: ExpenseWithRelations) => {
    setEditing(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategoryId(exp.category_id);
    setIsMealRelated(exp.is_meal_related);
    setPurchaseDate(exp.purchase_date);
    setPurchasedByMemberId(exp.purchased_by_member_id);
    setPaymentSource(exp.payment_source);
    setPaidByMemberId(exp.paid_by_member_id ?? exp.purchased_by_member_id);
    setPaymentMethod(exp.payment_method);
    setDescription(exp.description ?? '');
    setReceiptPath(exp.receipt_url);
    setFormOpen(true);
  };

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    const cat = categories.find((c) => c.id === nextCatId);
    if (cat) setIsMealRelated(cat.is_meal_related);
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'application/pdf': 'pdf',
    };
    const safeExt = allowedMimeToExt[file.type];
    if (!safeExt) {
      toast.error('Only JPG, PNG, WebP, or PDF receipts are allowed');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Receipt file must be under 5 MB');
      e.target.value = '';
      return;
    }
    setUploadingReceipt(true);
    try {
      const supabase = createClient();
      const uniqueToken =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}`;
      const storagePath = `${ctx.house.id}/${period.id}/${Date.now()}-${uniqueToken}.${safeExt}`;
      const { error } = await supabase.storage
        .from('receipts')
        .upload(storagePath, file, { upsert: false, contentType: file.type });
      if (error) throw error;
      setReceiptPath(storagePath);
      toast.success('Receipt attached');
    } catch {
      toast.error('Failed to upload receipt file. Please try again.');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const openReceiptPreview = async (path: string) => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from('receipts')
        .createSignedUrl(path, 300);
      if (error || !data?.signedUrl) throw error ?? new Error('Unable to load receipt');
      setPreviewUrl(data.signedUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load receipt');
    }
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = {
        periodId: period.id,
        title,
        amount: Number(amount),
        categoryId,
        purchaseDate,
        purchasedByMemberId: ctx.isAdmin ? purchasedByMemberId : ctx.currentMember.id,
        paymentSource,
        paidByMemberId:
          paymentSource === 'common_fund'
            ? null
            : ctx.isAdmin
              ? paidByMemberId
              : ctx.currentMember.id,
        paymentMethod,
        isMealRelated,
        description,
        receiptUrl: receiptPath,
      };
      const res = editing
        ? await updateExpenseAction(editing.id, payload)
        : await createExpenseAction(payload);
      if (!res.success) {
        toast.error(res.error ?? 'Could not save expense');
        return;
      }
      toast.success(res.message ?? 'Expense saved');
      setFormOpen(false);
    });
  };

  const handleApprove = (id: string) => {
    startTransition(async () => {
      const res = await decideExpenseApprovalAction({ id, status: 'approved' });
      if (!res.success) toast.error(res.error ?? 'Failed to approve');
      else toast.success(res.message ?? 'Approved');
    });
  };

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    startTransition(async () => {
      const res = await decideExpenseApprovalAction({
        id: rejectTarget.id,
        status: 'rejected',
        reason: rejectReason,
      });
      if (!res.success) toast.error(res.error ?? 'Failed to reject');
      else {
        toast.success('Expense rejected');
        setRejectTarget(null);
        setRejectReason('');
      }
    });
  };

  const handleDelete = (exp: ExpenseWithRelations) => {
    setDeleteTarget(exp);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    startTransition(async () => {
      const res = await deleteExpenseAction(targetId);
      if (!res.success) toast.error(res.error ?? 'Failed to delete');
      else toast.success('Expense deleted');
      setDeleteTarget(null);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Bazar & Expenses – ${period.label}`}
        description="Track groceries and shared house bills while clearly separating who bought items from whether payment came from personal money or the common house fund."
        actions={
          !isClosed ? (
            <Button onClick={openAddDialog}>
              <Plus className="h-4 w-4" />
              {ctx.isAdmin ? 'Add Expense' : 'Submit Expense'}
            </Button>
          ) : null
        }
      />

      {isClosed && (
        <PeriodLockBanner periodLabel={period.label} isAdmin={ctx.isAdmin} />
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Approved Monthly Expenses"
          value={formatCurrency(accounting.totalExpenses, sym)}
          subtitle={`Meal: ${formatCurrency(accounting.mealEligibleExpenses, sym)} • Shared: ${formatCurrency(accounting.sharedExpenses, sym)}`}
          icon={<ShoppingBasket className="h-4 w-4" />}
          tone="primary"
        />
        <StatCard
          title="Paid from Common Fund"
          value={formatCurrency(accounting.commonFundExpenses, sym)}
          subtitle="Deducted from house fund (not personal credit)"
          icon={<Landmark className="h-4 w-4" />}
        />
        <StatCard
          title="Personal Out-of-Pocket"
          value={formatCurrency(accounting.personalExpenses, sym)}
          subtitle="Credited to paying members' net balances"
          icon={<User className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Pending Approvals"
          value={String(accounting.pendingExpensesCount)}
          subtitle={formatCurrency(accounting.pendingExpensesAmount, sym) + ' awaiting admin'}
          icon={<Clock className="h-4 w-4" />}
          tone={accounting.pendingExpensesCount > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Pending Approval Queue (Admin Actionable / Member Visible) */}
      {pendingExpenses.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-900/60">
          <CardHeader>
            <CardTitle className="text-amber-800 dark:text-amber-300">
              Pending Expense Submissions ({pendingExpenses.length})
            </CardTitle>
            <CardDescription>
              Pending expenses do not affect the meal rate or member balances until
              approved by the House Admin.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingExpenses.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{exp.title}</span>
                    <Badge variant="outline">{exp.category_name}</Badge>
                    <Badge variant={exp.is_meal_related ? 'info' : 'secondary'}>
                      {exp.is_meal_related ? 'Meal-Eligible' : 'Shared Utility'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(exp.purchase_date)} • Bought by{' '}
                    <strong>{exp.purchased_by_name}</strong> •{' '}
                    {exp.payment_source === 'common_fund'
                      ? 'Paid from Common Fund'
                      : `Personal paid by ${exp.paid_by_name ?? exp.purchased_by_name}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="mr-2 font-bold tabular-nums">
                    {formatCurrency(exp.amount, sym)}
                  </span>
                  {ctx.isAdmin && !isClosed && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDialog(exp)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="positive"
                        disabled={isPending}
                        onClick={() => handleApprove(exp.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => setRejectTarget(exp)}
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

      {/* Analytics Row: Category Chart + Member Personal Spending */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Category-Wise Expenses</CardTitle>
            <CardDescription>
              Approved expense distribution across grocery and utility categories
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 items-center">
            <CategoryBreakdownChart data={categorySummary} currencySymbol={sym} />
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {categorySummary.map((cat) => (
                <div
                  key={cat.categoryId}
                  className="flex items-center justify-between text-xs gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate font-medium">{cat.categoryName}</span>
                  </div>
                  <span className="tabular-nums text-muted-foreground shrink-0">
                    {formatCurrency(cat.formattedAmount, sym)} ({cat.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Member-Wise Grocery Spending</CardTitle>
            <CardDescription>
              Separates personal out-of-pocket contributions from common-fund shopping trips
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead className="text-right">Trips</TableHead>
                  <TableHead className="text-right">Common Fund</TableHead>
                  <TableHead className="text-right">Personal Paid</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groceryContributors.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No approved purchases yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  groceryContributors.map((g) => (
                    <TableRow key={g.memberId}>
                      <TableCell className="font-medium">{g.memberName}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {g.tripCount}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatCurrency(g.commonFundPurchased, sym)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(g.personalSpent, sym)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Full Daily Expense Ledger */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Daily Expense History ({filteredExpenses.length})</CardTitle>
              <CardDescription>
                Complete house bazar & utility transaction ledger
              </CardDescription>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search title or buyer..."
                  className="pl-8 w-full lg:w-[190px]"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-full lg:w-[140px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger className="w-full lg:w-[145px]">
                  <SelectValue placeholder="Payment Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="common_fund">Common Fund</SelectItem>
                  <SelectItem value="personal">Personal Paid</SelectItem>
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
          {/* Mobile Expense Cards */}
          <div className="divide-y divide-border md:hidden">
            {filteredExpenses.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No expenses match the current filter.
              </p>
            ) : (
              filteredExpenses.map((exp) => {
                const canModify =
                  !isClosed &&
                  (ctx.isAdmin ||
                    (exp.submitted_by === ctx.userId && exp.status === 'pending'));
                return (
                  <div key={exp.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm leading-snug">{exp.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDisplayDate(exp.purchase_date)} • {exp.category_name} (
                          {exp.is_meal_related ? 'Meal' : 'Shared'})
                        </p>
                      </div>
                      <p className="font-bold text-sm tabular-nums shrink-0">
                        {formatCurrency(exp.amount, sym)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <ApprovalBadge status={exp.status} />
                      {exp.payment_source === 'common_fund' ? (
                        <Badge variant="secondary">Common Fund</Badge>
                      ) : (
                        <Badge variant="info">
                          Personal ({exp.paid_by_name ?? exp.purchased_by_name})
                        </Badge>
                      )}
                      <Badge variant="outline">
                        Bought: {exp.purchased_by_name}
                      </Badge>
                    </div>
                    {exp.description && (
                      <p className="text-xs text-muted-foreground">{exp.description}</p>
                    )}
                    {exp.rejection_reason && (
                      <p className="text-xs text-destructive">
                        Rejected: {exp.rejection_reason}
                      </p>
                    )}
                    {(exp.receipt_url || canModify) && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                        {exp.receipt_url && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => openReceiptPreview(exp.receipt_url!)}
                          >
                            <Receipt className="h-3.5 w-3.5 text-primary" />
                            Receipt
                          </Button>
                        )}
                        {canModify && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => openEditDialog(exp)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs text-destructive"
                              disabled={isPending}
                              onClick={() => handleDelete(exp)}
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
                <TableHead>Expense</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Purchased By</TableHead>
                <TableHead>Payment Source</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExpenses.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No expenses match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredExpenses.map((exp) => {
                  const canModify =
                    !isClosed &&
                    (ctx.isAdmin ||
                      (exp.submitted_by === ctx.userId && exp.status === 'pending'));
                  return (
                    <TableRow key={exp.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDisplayDate(exp.purchase_date)}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{exp.title}</div>
                        {exp.description && (
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {exp.description}
                          </div>
                        )}
                        {exp.rejection_reason && (
                          <div className="text-xs text-destructive">
                            Rejected: {exp.rejection_reason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-medium">
                            {exp.category_name}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {exp.is_meal_related ? 'Meal Rate' : 'Shared Split'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{exp.purchased_by_name}</TableCell>
                      <TableCell>
                        {exp.payment_source === 'common_fund' ? (
                          <Badge variant="secondary">Common Fund</Badge>
                        ) : (
                          <Badge variant="info">
                            Personal ({exp.paid_by_name ?? exp.purchased_by_name})
                          </Badge>
                        )}
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {PAYMENT_METHOD_LABELS[exp.payment_method]}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ApprovalBadge status={exp.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(exp.amount, sym)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {exp.receipt_url && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openReceiptPreview(exp.receipt_url!)}
                              title="View receipt"
                            >
                              <Receipt className="h-4 w-4 text-primary" />
                            </Button>
                          )}
                          {canModify && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditDialog(exp)}
                                title="Edit expense"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isPending}
                                onClick={() => handleDelete(exp)}
                                title="Delete expense"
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

      {/* Add / Edit Expense Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit Expense Record' : 'Record Bazar or House Expense'}
            </DialogTitle>
            <DialogDescription>
              {ctx.isAdmin
                ? 'Expenses entered by House Admin are automatically approved.'
                : 'Your submitted expense will enter Pending status for House Admin approval.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitExpense} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="expTitle">Expense Title</Label>
                <Input
                  id="expTitle"
                  required
                  placeholder="e.g. Weekly Chicken, Fish & Veggies"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expAmt">Amount ({sym})</Label>
                <Input
                  id="expAmt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={categoryId} onValueChange={handleCategoryChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.is_meal_related ? 'Meal' : 'Shared'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expDate">Purchase Date</Label>
                <Input
                  id="expDate"
                  type="date"
                  required
                  min={period.start_date}
                  max={period.end_date}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </div>
            </div>

            {/* Meal Eligibility Switch (Admin Only Override) */}
            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5">
              <div>
                <p className="text-sm font-medium">Include in Monthly Meal Rate</p>
                <p className="text-xs text-muted-foreground">
                  {ctx.isAdmin
                    ? 'Turn off for utilities (Electricity, Water, Internet, Cleaning) so they allocate separately.'
                    : 'Automatically set by category (only House Admin can override).'}
                </p>
              </div>
              <Switch
                checked={isMealRelated}
                disabled={!ctx.isAdmin}
                onCheckedChange={setIsMealRelated}
              />
            </div>

            {/* Purchased By vs Payment Source (Key Accounting Rule) */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Purchased By (Who Shopped)</Label>
                <Select
                  value={purchasedByMemberId}
                  onValueChange={(v) => {
                    setPurchasedByMemberId(v);
                    if (paymentSource === 'personal' && !editing) {
                      setPaidByMemberId(v);
                    }
                  }}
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

              <div className="space-y-1.5">
                <Label>Payment Source</Label>
                <Select
                  value={paymentSource}
                  onValueChange={(v) => setPaymentSource(v as PaymentSource)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="common_fund">
                      Common House Fund (Not Personal Credit)
                    </SelectItem>
                    <SelectItem value="personal">
                      Personal Money (Out-of-Pocket Credit)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {paymentSource === 'personal' && (
                <div className="space-y-1.5">
                  <Label>Paid By (Member Credited)</Label>
                  <Select
                    value={paidByMemberId}
                    onValueChange={setPaidByMemberId}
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
              )}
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
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expDesc">Description / Items (Optional)</Label>
              <Textarea
                id="expDesc"
                rows={2}
                placeholder="Itemized notes, shop name, etc."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expReceipt">Receipt Image / PDF (Optional, max 5MB)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="expReceipt"
                  type="file"
                  accept="image/*,application/pdf"
                  disabled={uploadingReceipt}
                  onChange={handleReceiptUpload}
                />
                {uploadingReceipt && <Spinner className="h-4 w-4  shrink-0"/>}
              </div>
              {receiptPath && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Upload className="h-3 w-3" /> Receipt attached and stored securely.
                </p>
              )}
            </div>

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
                {editing ? 'Save Changes' : ctx.isAdmin ? 'Save & Approve' : 'Submit for Approval'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Expense Submission</DialogTitle>
            <DialogDescription>
              Provide a brief reason for rejecting{' '}
              <strong>{rejectTarget?.title}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <Textarea
              required
              placeholder="e.g. Duplicate entry or wrong receipt amount"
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
      <Dialog
        open={Boolean(previewUrl)}
        onOpenChange={(open) => !open && setPreviewUrl(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Attached Receipt</DialogTitle>
          </DialogHeader>
          {previewUrl && (
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Expense receipt"
                className="w-full max-h-[65vh] object-contain rounded-lg border border-border"
              />
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <a href={previewUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    Open Original
                  </a>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Expense Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Expense?"
        description="This expense record will be permanently removed and the monthly meal rate and balances will update."
        details={
          deleteTarget
            ? [
                { label: 'Item', value: deleteTarget.title },
                {
                  label: 'Amount',
                  value: formatCurrency(deleteTarget.amount, sym),
                  highlight: true,
                },
                { label: 'Category', value: deleteTarget.category_name },
                {
                  label: 'Date',
                  value: formatDisplayDate(deleteTarget.purchase_date),
                },
              ]
            : undefined
        }
        confirmLabel="Delete Expense"
        tone="destructive"
        loading={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
