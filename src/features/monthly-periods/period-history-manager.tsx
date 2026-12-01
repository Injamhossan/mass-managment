'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import {
  CalendarClock,
  Eye,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodArchiveSummary } from '@/lib/data/queries';
import type { AuthHouseContext, MonthlyPeriodRow } from '@/types/member.types';
import {
  closeMonthlyPeriodAction,
  createMonthlyPeriodAction,
  reopenMonthlyPeriodAction,
} from '@/actions/accounting.actions';
import { usePeriodSelection } from '@/hooks/use-period-query';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDateTime } from '@/lib/date';
import { PageHeader } from '@/components/shared/page-header';
import { PeriodStatusBadge } from '@/components/shared/status-badge';
import { PeriodTrendChart } from '@/components/charts/financial-charts';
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

interface PeriodHistoryManagerProps {
  ctx: AuthHouseContext;
  selectedPeriodId: string;
  archive: PeriodArchiveSummary[];
  currentYear: number;
  currentMonth: number;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function PeriodHistoryManager({
  ctx,
  selectedPeriodId,
  archive,
  currentYear,
  currentMonth,
}: PeriodHistoryManagerProps) {
  const sym = ctx.house.currency_symbol;
  const { selectPeriod, isPending: switching } = usePeriodSelection();
  const [isPending, startTransition] = useTransition();

  // Create period dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newYear, setNewYear] = useState(String(currentYear));
  const [newMonth, setNewMonth] = useState(String(currentMonth));
  const [newNotes, setNewNotes] = useState('');

  // Close period dialog
  const [closeTarget, setCloseTarget] = useState<PeriodArchiveSummary | null>(null);
  const [closeNotes, setCloseNotes] = useState('');

  // Reopen period dialog
  const [reopenTarget, setReopenTarget] = useState<MonthlyPeriodRow | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const trendData = [...archive].reverse().map((item) => ({
    label: item.period.label.replace(/ (\d{4})$/, " '$1".slice(0, 3) + item.period.label.slice(-2)),
    totalExpenses: item.totalExpenses,
    totalCollections: item.totalCollections,
    mealRate: item.mealRateNumber ?? 0,
  }));

  const handleCreatePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createMonthlyPeriodAction({
        year: Number(newYear),
        month: Number(newMonth),
        notes: newNotes,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to create period');
        return;
      }
      toast.success(res.message ?? 'Period created');
      setCreateOpen(false);
      setNewNotes('');
      if (res.data?.periodId) {
        selectPeriod(res.data.periodId, '/dashboard');
      }
    });
  };

  const handleClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeTarget) return;
    startTransition(async () => {
      const res = await closeMonthlyPeriodAction({
        periodId: closeTarget.period.id,
        notes: closeNotes,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Could not close month');
        return;
      }
      toast.success(res.message ?? 'Period closed');
      setCloseTarget(null);
      setCloseNotes('');
    });
  };

  const handleReopen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget) return;
    startTransition(async () => {
      const res = await reopenMonthlyPeriodAction({
        periodId: reopenTarget.id,
        reason: reopenReason,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Could not reopen month');
        return;
      }
      toast.success(res.message ?? 'Period reopened');
      setReopenTarget(null);
      setReopenReason('');
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Previous Months & Accounting Periods"
        description="Every calendar month has independent meals, expenses, collections, and settlements. Historical records are permanently preserved."
        actions={
          ctx.isAdmin ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Monthly Period
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Multi-Month Financial Trend</CardTitle>
          <CardDescription>
            Expenses vs approved collections across all accounting periods
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PeriodTrendChart data={trendData} currencySymbol={sym} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            Accounting Period Archive ({archive.length})
          </CardTitle>
          <CardDescription>
            Select any period to inspect its full dashboard, meals, expenses, and reports.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Period Cards */}
          <div className="divide-y divide-border md:hidden">
            {archive.map((item) => {
              const isSelected = item.period.id === selectedPeriodId;
              return (
                <div key={item.period.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm flex items-center gap-1.5">
                        {item.period.label}
                        {isSelected && (
                          <Badge variant="info" className="text-[10px]">
                            Viewing
                          </Badge>
                        )}
                      </p>
                      {item.period.closed_at && (
                        <p className="text-[11px] text-muted-foreground">
                          Closed {formatDisplayDateTime(item.period.closed_at)}
                        </p>
                      )}
                    </div>
                    <PeriodStatusBadge status={item.period.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-secondary/40 p-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Meals / Rate</span>
                      <span className="font-medium tabular-nums">
                        {formatMeals(item.totalMeals)} • {item.mealRateDisplay}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Expenses</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(item.totalExpenses, sym)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Collections</span>
                      <span className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.totalCollections, sym)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Common Fund</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(item.remainingCommonFund, sym)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      disabled={switching}
                      onClick={() => selectPeriod(item.period.id, '/dashboard')}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Button>
                    {ctx.isAdmin &&
                      (item.period.status === 'open' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs"
                          onClick={() => setCloseTarget(item)}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Close
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => setReopenTarget(item.period)}
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Reopen
                        </Button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet & Desktop Table */}
          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Meals</TableHead>
                <TableHead className="text-right">Meal Rate</TableHead>
                <TableHead className="text-right">Expenses</TableHead>
                <TableHead className="text-right">Collections</TableHead>
                <TableHead className="text-right">Common Fund</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {archive.map((item) => {
                const isSelected = item.period.id === selectedPeriodId;
                return (
                  <TableRow key={item.period.id}>
                    <TableCell>
                      <div className="font-semibold flex items-center gap-2">
                        {item.period.label}
                        {isSelected && (
                          <Badge variant="info" className="text-[10px]">
                            Viewing
                          </Badge>
                        )}
                      </div>
                      {item.period.closed_at && (
                        <div className="text-[11px] text-muted-foreground">
                          Closed {formatDisplayDateTime(item.period.closed_at)}
                        </div>
                      )}
                      {item.period.reopen_reason && (
                        <div className="text-[11px] text-amber-600">
                          Reopened: {item.period.reopen_reason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <PeriodStatusBadge status={item.period.status} />
                        {item.pendingCount > 0 && (
                          <span className="text-[10px] text-amber-600">
                            {item.pendingCount} pending
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMeals(item.totalMeals)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.mealRateDisplay}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(item.totalExpenses, sym)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(item.totalCollections, sym)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(item.remainingCommonFund, sym)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={switching}
                          onClick={() => selectPeriod(item.period.id, '/dashboard')}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                        {ctx.isAdmin &&
                          (item.period.status === 'open' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setCloseTarget(item)}
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Close
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setReopenTarget(item.period)}
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Reopen
                            </Button>
                          ))}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create Period Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Monthly Accounting Period</DialogTitle>
            <DialogDescription>
              Starts a fresh accounting ledger for the selected month without altering
              any previous months&apos; records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePeriod} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Month</Label>
                <Select value={newMonth} onValueChange={setNewMonth}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, idx) => (
                      <SelectItem key={m} value={String(idx + 1)}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="periodYear">Year</Label>
                <Input
                  id="periodYear"
                  type="number"
                  min={2020}
                  max={2100}
                  required
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="periodNotes">Notes (Optional)</Label>
              <Textarea
                id="periodNotes"
                rows={2}
                placeholder="Optional note for this period"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Spinner className="h-4 w-4"/>}
                Create Period
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Close Dialog */}
      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => !open && setCloseTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close {closeTarget?.period.label}</DialogTitle>
            <DialogDescription>
              Closing snapshots final settlements and makes this period read-only for
              members.
            </DialogDescription>
          </DialogHeader>
          {closeTarget && closeTarget.pendingCount > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {closeTarget.pendingCount} pending approval(s) must be resolved before
              closing this month.
            </div>
          )}
          <form onSubmit={handleClose} className="space-y-4">
            <Textarea
              placeholder="Optional closing notes"
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || (closeTarget?.pendingCount ?? 0) > 0}
              >
                Confirm Close
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reopen Dialog */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => !open && setReopenTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen {reopenTarget?.label}</DialogTitle>
            <DialogDescription>
              Enter a clear reason for reopening this closed month (recorded in Audit
              Logs).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopen} className="space-y-4">
            <Textarea
              required
              minLength={5}
              placeholder="Reason for reopening..."
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Reopen Period
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
