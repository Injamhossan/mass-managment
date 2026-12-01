'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Lock,
  Receipt,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { MemberAccountingRow } from '@/types/accounting.types';
import type { AuthHouseContext } from '@/types/member.types';
import {
  closeMonthlyPeriodAction,
  reopenMonthlyPeriodAction,
  toggleSettlementPaidAction,
} from '@/actions/accounting.actions';
import { buildMemberStatementCsv, downloadCsvFile } from '@/lib/exports/csv';
import { downloadMemberReceiptPdf } from '@/lib/exports/pdf';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDateTime } from '@/lib/date';
import { PageHeader, PeriodLockBanner } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { SettlementBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface AccountingWorkspaceProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
}

export function AccountingWorkspace({ ctx, dataset }: AccountingWorkspaceProps) {
  const { period, accounting } = dataset;
  const sym = ctx.house.currency_symbol;
  const isClosed = period.status === 'closed';

  const [isPending, startTransition] = useTransition();
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeNotes, setCloseNotes] = useState('');
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const handleToggleSettled = (memberId: string, nextVal: boolean) => {
    startTransition(async () => {
      const res = await toggleSettlementPaidAction(period.id, memberId, nextVal);
      if (!res.success) toast.error(res.error ?? 'Could not update settlement');
      else toast.success(res.message ?? 'Updated');
    });
  };

  const handleClosePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await closeMonthlyPeriodAction({
        periodId: period.id,
        notes: closeNotes,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to close month');
        return;
      }
      toast.success(res.message ?? 'Month closed');
      setCloseModalOpen(false);
      setCloseNotes('');
    });
  };

  const handleReopenPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await reopenMonthlyPeriodAction({
        periodId: period.id,
        reason: reopenReason,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to reopen month');
        return;
      }
      toast.success(res.message ?? 'Month reopened');
      setReopenModalOpen(false);
      setReopenReason('');
    });
  };

  const pendingApprovals =
    accounting.pendingExpensesCount + accounting.pendingCollectionsCount;

  const handleMemberPdf = (m: MemberAccountingRow) => {
    const memberProfile = dataset.members.find((x) => x.id === m.memberId);
    downloadMemberReceiptPdf({
      house: ctx.house,
      period,
      accounting,
      memberAccounting: m,
      memberProfile,
      meals: dataset.meals,
      expenses: dataset.expenses,
      collections: dataset.collections,
    });
    toast.success(`Downloaded A-Z PDF receipt for ${m.memberName}`);
  };

  const handleMemberCsv = (m: MemberAccountingRow) => {
    const memberProfile = dataset.members.find((x) => x.id === m.memberId);
    const csv = buildMemberStatementCsv({
      house: ctx.house,
      period,
      accounting,
      memberAccounting: m,
      memberProfile,
      meals: dataset.meals,
      expenses: dataset.expenses,
      collections: dataset.collections,
    });
    const safeMember = m.memberName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'member';
    const safePeriod = period.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadCsvFile(`messmate_az_${safeMember}_${safePeriod}.csv`, csv);
    toast.success(`Downloaded A-Z CSV for ${m.memberName}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Automatic Accounting & Settlement – ${period.label}`}
        description="Exact decimal settlement engine with automatic cent reconciliation and double-entry balance proof."
        actions={
          ctx.isAdmin ? (
            isClosed ? (
              <Button variant="outline" onClick={() => setReopenModalOpen(true)}>
                <Unlock className="h-4 w-4" />
                Reopen Month
              </Button>
            ) : (
              <Button onClick={() => setCloseModalOpen(true)}>
                <Lock className="h-4 w-4" />
                Close & Finalize Month
              </Button>
            )
          ) : null
        }
      />

      {isClosed && (
        <PeriodLockBanner periodLabel={period.label} isAdmin={ctx.isAdmin} />
      )}

      {/* Ledger Integrity Verification Banner */}
      <Card
        className={
          accounting.isLedgerBalanced
            ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
            : 'border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20'
        }
      >
        <CardContent className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            {accounting.isLedgerBalanced ? (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">
                {accounting.isLedgerBalanced
                  ? 'Double-Entry Ledger Verified – Exact Cent Balance (0.00 Discrepancy)'
                  : 'Meal-Eligible Expenses Awaiting Meal Entries'}
              </p>
              <p className="text-xs text-muted-foreground">
                Common Fund Cash ({formatCurrency(accounting.remainingCommonFundBalance, sym)}) + Member Dues / Receivables ({formatCurrency(accounting.totalReceivables, sym)}) = Member Refunds / Payables ({formatCurrency(accounting.totalPayables, sym)})
                {Number(accounting.unallocatedMealExpenses) > 0 &&
                  ` • Unallocated meal expenses: ${formatCurrency(accounting.unallocatedMealExpenses, sym)} (log meals to allocate)`}
              </p>
            </div>
          </div>
          <Badge variant={accounting.isLedgerBalanced ? 'positive' : 'warning'}>
            {accounting.isLedgerBalanced ? 'Balanced ✓' : 'Awaiting Meals'}
          </Badge>
        </CardContent>
      </Card>

      {/* Accounting Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Monthly Meal Rate"
          value={accounting.mealRateDisplay}
          subtitle={`${formatCurrency(accounting.mealEligibleExpenses, sym)} ÷ ${formatMeals(accounting.totalMeals)} meals`}
          icon={<Calculator className="h-4 w-4" />}
          tone="primary"
        />
        <StatCard
          title="Total Allocated Member Costs"
          value={formatCurrency(accounting.totalAllocatedMemberCosts, sym)}
          subtitle={`Meal: ${formatCurrency(accounting.mealEligibleExpenses, sym)} • Shared (${accounting.policy === 'equal_active' ? 'Equal' : 'Proportional'}): ${formatCurrency(accounting.sharedExpenses, sym)}`}
          icon={<Calculator className="h-4 w-4" />}
        />
        <StatCard
          title="Remaining Common Fund"
          value={formatCurrency(accounting.remainingCommonFundBalance, sym)}
          subtitle={`Collected ${formatCurrency(accounting.totalApprovedContributions, sym)} − Fund Spent ${formatCurrency(accounting.commonFundExpenses, sym)}`}
          icon={<Landmark className="h-4 w-4" />}
          tone={
            accounting.remainingCommonFundBalanceNumber >= 0 ? 'positive' : 'negative'
          }
        />
        <StatCard
          title="Receivables vs Payables"
          value={`${formatCurrency(accounting.totalReceivables, sym)} / ${formatCurrency(accounting.totalPayables, sym)}`}
          subtitle="Total member dues vs total member refunds"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* Formula Reference Card */}
      <Card>
        <CardHeader>
          <CardTitle>Transparent Accounting Formulas</CardTitle>
          <CardDescription>
            Every calculation below runs with exact decimal precision (no floating-point
            rounding drift)
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-1">
            <p className="font-semibold text-foreground">1. Monthly Meal Rate</p>
            <p className="font-mono text-muted-foreground">
              Meal-Eligible Expenses ÷ Total Meals
            </p>
            <p className="text-muted-foreground">
              Shared utilities are excluded from the meal rate and split via{' '}
              <strong>
                {accounting.policy === 'equal_active'
                  ? 'Equal Split (Active Members)'
                  : 'Proportional to Meals'}
              </strong>
              .
            </p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-1">
            <p className="font-semibold text-foreground">2. Member Net Balance</p>
            <p className="font-mono text-muted-foreground">
              Approved Deposits + Personal Bazar − Allocated Costs
            </p>
            <p className="text-muted-foreground">
              Expenses paid from the <strong>Common House Fund</strong> never count as
              personal member credit.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-1">
            <p className="font-semibold text-foreground">3. Settlement Interpretation</p>
            <p className="text-emerald-700 dark:text-emerald-400">
              • Positive (+): Member will receive money
            </p>
            <p className="text-red-600 dark:text-red-400">
              • Negative (−): Member needs to pay
            </p>
            <p className="text-muted-foreground">• Zero (0.00): Fully settled</p>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Member-Wise Settlement Table */}
      <Card>
        <CardHeader>
          <CardTitle>Detailed Member-Wise Settlement Statement</CardTitle>
          <CardDescription>
            Full cost allocation, contributions, personal grocery credits, and final
            pay/receive status
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Settlement Cards */}
          <div className="divide-y divide-border md:hidden">
            {accounting.members.map((m) => (
              <div key={m.memberId} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{m.memberName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatMeals(m.totalMeals)} meals
                      {m.settledAt && ` • Settled ${formatDisplayDateTime(m.settledAt)}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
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
                    <SettlementBadge status={m.settlementStatus} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-secondary/40 p-2.5 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Meal Cost</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(m.mealCost, sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Shared Cost</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(m.sharedCost, sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Deposited</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(m.approvedContributions, sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Personal Paid</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(m.personalExpensesPaid, sym)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => handleMemberPdf(m)}
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      PDF Receipt
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      onClick={() => handleMemberCsv(m)}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      CSV
                    </Button>
                  </div>
                  {ctx.isAdmin && m.settlementStatus !== 'settled' && (
                    <Button
                      size="sm"
                      className="h-8 text-xs"
                      variant={m.isPaidSettled ? 'positive' : 'outline'}
                      disabled={isPending}
                      onClick={() =>
                        handleToggleSettled(m.memberId, !m.isPaidSettled)
                      }
                    >
                      {m.isPaidSettled ? 'Settled ✓' : 'Mark Settled'}
                    </Button>
                  )}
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
                <TableHead className="text-right">Meals</TableHead>
                <TableHead className="text-right">Meal Cost</TableHead>
                <TableHead className="text-right">Other Costs</TableHead>
                <TableHead className="text-right">Total Cost</TableHead>
                <TableHead className="text-right">Contributed</TableHead>
                <TableHead className="text-right">Personal Paid</TableHead>
                <TableHead className="text-right">Final Balance</TableHead>
                <TableHead className="text-right">Pay / Receive</TableHead>
                <TableHead className="text-right">Receipt / CSV</TableHead>
                {ctx.isAdmin && <TableHead className="text-right">Settlement</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounting.members.map((m) => (
                <TableRow key={m.memberId}>
                  <TableCell className="font-medium">
                    <div>{m.memberName}</div>
                    {m.settledAt && (
                      <div className="text-[11px] text-emerald-600">
                        Settled {formatDisplayDateTime(m.settledAt)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMeals(m.totalMeals)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(m.mealCost, sym)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(m.sharedCost, sym)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(m.totalAllocatedCost, sym)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(m.approvedContributions, sym)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(m.personalExpensesPaid, sym)}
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
                    <div className="flex flex-col items-end gap-1">
                      <SettlementBadge status={m.settlementStatus} />
                      {m.settlementStatus === 'to_pay' && (
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums">
                          Pay {formatCurrency(m.amountToPay, sym)}
                        </span>
                      )}
                      {m.settlementStatus === 'to_receive' && (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          Receive {formatCurrency(m.amountToReceive, sym)}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleMemberPdf(m)}
                        title={`Download A-Z PDF receipt for ${m.memberName}`}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleMemberCsv(m)}
                        title={`Download A-Z CSV for ${m.memberName}`}
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        CSV
                      </Button>
                    </div>
                  </TableCell>
                  {ctx.isAdmin && (
                    <TableCell className="text-right">
                      {m.settlementStatus !== 'settled' ? (
                        <Button
                          size="sm"
                          variant={m.isPaidSettled ? 'positive' : 'outline'}
                          disabled={isPending}
                          onClick={() =>
                            handleToggleSettled(m.memberId, !m.isPaidSettled)
                          }
                        >
                          {m.isPaidSettled ? 'Settled ✓' : 'Mark Settled'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Even</span>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-bold">House Total</TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatMeals(accounting.totalMeals)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.mealEligibleExpenses, sym)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.sharedExpenses, sym)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.totalAllocatedMemberCosts, sym)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.totalApprovedContributions, sym)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.personalExpenses, sym)}
                </TableCell>
                <TableCell className="text-right font-bold tabular-nums">
                  {formatCurrency(accounting.remainingCommonFundBalance, sym)}
                </TableCell>
                <TableCell colSpan={ctx.isAdmin ? 3 : 2} className="text-right text-xs">
                  Common Fund Remainder
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Close Month Dialog */}
      <Dialog open={closeModalOpen} onOpenChange={setCloseModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Monthly Period – {period.label}</DialogTitle>
            <DialogDescription>
              Closing locks this month as read-only for members and snapshots all final
              settlement records into PostgreSQL. You can reopen it later with a logged
              reason if needed.
            </DialogDescription>
          </DialogHeader>
          {pendingApprovals > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <strong>{pendingApprovals} pending approval(s)</strong> remain in{' '}
              {period.label}. Please approve or reject all pending expenses and
              collections before closing this month.
            </div>
          )}
          <form onSubmit={handleClosePeriod} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="closeNotes">Closing Notes (Optional)</Label>
              <Textarea
                id="closeNotes"
                placeholder="e.g. All utility bills verified and final balances reviewed."
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || pendingApprovals > 0}
              >
                {isPending && <Spinner className="h-4 w-4"/>}
                Confirm & Close Month
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reopen Closed Month Dialog */}
      <Dialog open={reopenModalOpen} onOpenChange={setReopenModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen Closed Month – {period.label}</DialogTitle>
            <DialogDescription>
              A clear reason is mandatory and will be permanently recorded in the house
              Audit Logs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenPeriod} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reopenReason">Reason for Reopening</Label>
              <Textarea
                id="reopenReason"
                required
                minLength={5}
                placeholder="e.g. Late electricity bill receipt received and needs to be added."
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner className="h-4 w-4"/>}
                Reopen Period
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
