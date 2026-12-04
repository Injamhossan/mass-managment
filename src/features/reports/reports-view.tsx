'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileSpreadsheet,
  FileText,
  Minus,
  Receipt,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { MemberAccountingRow } from '@/types/accounting.types';
import type { AuthHouseContext } from '@/types/member.types';
import {
  downloadMemberReceiptPdf,
  downloadMonthlyReportPdf,
} from '@/lib/exports/pdf';
import {
  buildCsvString,
  buildMemberStatementCsv,
  downloadCsvFile,
  groupMemberDailyMeals,
} from '@/lib/exports/csv';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/date';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';
import { PageHeader } from '@/components/shared/page-header';
import {
  ApprovalBadge,
  SettlementBadge,
} from '@/components/shared/status-badge';
import { PeriodTrendChart } from '@/components/charts/financial-charts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface ReportsViewProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
  previousDataset: PeriodFullDataset | null;
}

function DeltaPill({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) < 0.05) {
    return (
      <Badge variant="secondary" className="gap-0.5">
        <Minus className="h-3 w-3" /> 0%
      </Badge>
    );
  }
  const up = pct > 0;
  return (
    <Badge variant={up ? 'warning' : 'positive'} className="gap-0.5 tabular-nums">
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(pct).toFixed(1)}%
    </Badge>
  );
}

export function ReportsView({ ctx, dataset, previousDataset }: ReportsViewProps) {
  const { period, accounting, categorySummary, expenses, collections, meals } = dataset;
  const sym = ctx.house.currency_symbol;
  const [selectedMemberId, setSelectedMemberId] = useState(ctx.currentMember.id);

  const selectedMemberAccounting =
    accounting.members.find((m) => m.memberId === selectedMemberId) ??
    accounting.members[0];

  const personalCollections = collections.filter(
    (c) => c.member_id === selectedMemberAccounting?.memberId
  );
  const personalExpenses = expenses.filter(
    (e) =>
      e.purchased_by_member_id === selectedMemberAccounting?.memberId ||
      e.paid_by_member_id === selectedMemberAccounting?.memberId
  );
  const personalDailyMeals = selectedMemberAccounting
    ? groupMemberDailyMeals(meals, selectedMemberAccounting.memberId)
    : [];
  const houseSharedBills = expenses.filter(
    (e) => e.status === 'approved' && !e.is_meal_related
  );

  const handleDownloadMemberPdf = (memberRow: MemberAccountingRow) => {
    const memberProfile = dataset.members.find((m) => m.id === memberRow.memberId);
    downloadMemberReceiptPdf({
      house: ctx.house,
      period,
      accounting,
      memberAccounting: memberRow,
      memberProfile,
      meals,
      expenses,
      collections,
    });
    toast.success(`Downloaded A-Z PDF receipt for ${memberRow.memberName}`);
  };

  const handleDownloadMemberCsv = (memberRow: MemberAccountingRow) => {
    const memberProfile = dataset.members.find((m) => m.id === memberRow.memberId);
    const csv = buildMemberStatementCsv({
      house: ctx.house,
      period,
      accounting,
      memberAccounting: memberRow,
      memberProfile,
      meals,
      expenses,
      collections,
    });
    const safeMember =
      memberRow.memberName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'member';
    const safePeriod = period.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadCsvFile(`hishably_az_${safeMember}_${safePeriod}.csv`, csv);
    toast.success(`Downloaded A-Z CSV statement for ${memberRow.memberName}`);
  };

  const slug = `${ctx.house.name}_${period.label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');

  const handleDownloadPdf = () => {
    downloadMonthlyReportPdf({
      house: ctx.house,
      period,
      accounting,
      categorySummary,
      expenses,
      collections,
    });
    toast.success('PDF financial statement downloaded');
  };

  const handleExportSettlementCsv = () => {
    const csv = buildCsvString(
      [
        'Member',
        'Meals',
        'Meal Rate',
        'Meal Cost',
        'Shared Cost',
        'Total Cost',
        'Approved Contributions',
        'Personal Expenses Paid',
        'Net Balance',
        'Status',
      ],
      accounting.members.map((m) => [
        m.memberName,
        m.totalMeals,
        accounting.mealRateExact ?? 'Not Available',
        m.mealCost,
        m.sharedCost,
        m.totalAllocatedCost,
        m.approvedContributions,
        m.personalExpensesPaid,
        m.netBalance,
        m.settlementStatus,
      ])
    );
    downloadCsvFile(`hishably_settlement_${slug}.csv`, csv);
    toast.success('Settlement CSV exported');
  };

  const handleExportExpensesCsv = () => {
    const csv = buildCsvString(
      [
        'Date',
        'Title',
        'Category',
        'Meal Eligible',
        'Purchased By',
        'Payment Source',
        'Paid By',
        'Method',
        'Status',
        'Amount',
      ],
      expenses.map((e) => [
        e.purchase_date,
        e.title,
        e.category_name,
        e.is_meal_related ? 'Yes' : 'No',
        e.purchased_by_name,
        e.payment_source,
        e.paid_by_name ?? 'Common Fund',
        PAYMENT_METHOD_LABELS[e.payment_method],
        e.status,
        e.amount,
      ])
    );
    downloadCsvFile(`hishably_expenses_${slug}.csv`, csv);
    toast.success('Expenses CSV exported');
  };

  const handleExportCollectionsCsv = () => {
    const csv = buildCsvString(
      ['Date', 'Member', 'Method', 'Transaction Ref', 'Note', 'Status', 'Amount'],
      collections.map((c) => [
        c.collection_date,
        c.member_name,
        PAYMENT_METHOD_LABELS[c.payment_method],
        c.transaction_ref ?? '',
        c.note ?? '',
        c.status,
        c.amount,
      ])
    );
    downloadCsvFile(`hishably_collections_${slug}.csv`, csv);
    toast.success('Collections CSV exported');
  };

  const handleExportMealsCsv = () => {
    const csv = buildCsvString(
      ['Date', 'Member', 'Meal Type', 'Quantity', 'Note'],
      meals
        .filter((m) => Number(m.quantity) > 0)
        .map((m) => [m.meal_date, m.member_name, m.meal_type, m.quantity, m.note ?? ''])
    );
    downloadCsvFile(`hishably_meals_${slug}.csv`, csv);
    toast.success('Meals CSV exported');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Monthly Financial Reports – ${period.label}`}
        description="Audit-ready house financial statements, individual member reports, month-over-month comparison, and PDF/CSV exports."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportSettlementCsv}>
              <FileSpreadsheet className="h-4 w-4" />
              Settlement CSV
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/reports/export?periodId=${period.id}&type=settlement`}>
                <Download className="h-4 w-4" />
                API CSV
              </a>
            </Button>
            <Button size="sm" onClick={handleDownloadPdf}>
              <FileText className="h-4 w-4" />
              Download PDF Statement
            </Button>
          </>
        }
      />

      <Tabs defaultValue="settlement">
        <TabsList>
          <TabsTrigger value="settlement">Settlement Report</TabsTrigger>
          <TabsTrigger value="member">Member Statement</TabsTrigger>
          <TabsTrigger value="meals">Meal Report</TabsTrigger>
          <TabsTrigger value="expenses">Expense Report</TabsTrigger>
          <TabsTrigger value="collections">Collection Report</TabsTrigger>
          <TabsTrigger value="comparison">Prev Month Comparison</TabsTrigger>
        </TabsList>

        {/* 1. Settlement Report */}
        <TabsContent value="settlement">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Payment Settlement Report – {period.label}</CardTitle>
                <CardDescription>
                  Meal Rate: <strong>{accounting.mealRateDisplay}</strong> • Total
                  Expenses: <strong>{formatCurrency(accounting.totalExpenses, sym)}</strong>{' '}
                  • Common Fund Remainder:{' '}
                  <strong>
                    {formatCurrency(accounting.remainingCommonFundBalance, sym)}
                  </strong>
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportSettlementCsv}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Settlement Cards */}
              <div className="divide-y divide-border md:hidden">
                {accounting.members.map((m) => (
                  <div key={m.memberId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm">{m.memberName}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatMeals(m.totalMeals)} meals • Total Cost{' '}
                          {formatCurrency(m.totalAllocatedCost, sym)}
                        </p>
                      </div>
                      <div className="text-right space-y-1">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            m.netBalanceNumber > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : m.netBalanceNumber < 0
                                ? 'text-red-600 dark:text-red-400'
                                : ''
                          }`}
                        >
                          {formatCurrency(m.netBalance, sym, { signed: true })}
                        </p>
                        <SettlementBadge status={m.settlementStatus} />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => handleDownloadMemberPdf(m)}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        PDF Receipt
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={() => handleDownloadMemberCsv(m)}
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        A-Z CSV
                      </Button>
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
                    <TableHead className="text-right">Shared</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                    <TableHead className="text-right">Contributed</TableHead>
                    <TableHead className="text-right">Personal Bazar</TableHead>
                    <TableHead className="text-right">Net Balance</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                    <TableHead className="text-right">Individual A-Z</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounting.members.map((m) => (
                    <TableRow key={m.memberId}>
                      <TableCell className="font-medium">{m.memberName}</TableCell>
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
                              : ''
                        }`}
                      >
                        {formatCurrency(m.netBalance, sym, { signed: true })}
                      </TableCell>
                      <TableCell className="text-right">
                        <SettlementBadge status={m.settlementStatus} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadMemberPdf(m)}
                            title={`Download A-Z PDF receipt for ${m.memberName}`}
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            PDF
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDownloadMemberCsv(m)}
                            title={`Download A-Z CSV for ${m.memberName}`}
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            CSV
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Individual Member Statement & Personal Transaction History */}
        <TabsContent value="member" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Individual Member A-Z Receipt & Statement</CardTitle>
                <CardDescription>
                  Complete monthly breakdown (daily meals, shared bills, deposits,
                  personal bazar & final balance) with 1-click PDF Receipt & CSV download
                </CardDescription>
              </div>
              <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
                <Select
                  value={selectedMemberAccounting?.memberId ?? ''}
                  onValueChange={setSelectedMemberId}
                >
                  <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue placeholder="Choose member" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounting.members.map((m) => (
                      <SelectItem key={m.memberId} value={m.memberId}>
                        {m.memberName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedMemberAccounting && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadMemberCsv(selectedMemberAccounting)}
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      Download A-Z CSV
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleDownloadMemberPdf(selectedMemberAccounting)}
                    >
                      <Receipt className="h-4 w-4" />
                      Download Receipt (PDF)
                    </Button>
                  </>
                )}
              </div>
            </CardHeader>
            {selectedMemberAccounting && (
              <CardContent className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-border bg-secondary/40 p-4">
                    <p className="text-xs text-muted-foreground">Total Meals</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">
                      {formatMeals(selectedMemberAccounting.totalMeals)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      B:{formatMeals(selectedMemberAccounting.breakfastMeals)} • L:
                      {formatMeals(selectedMemberAccounting.lunchMeals)} • D:
                      {formatMeals(selectedMemberAccounting.dinnerMeals)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 p-4">
                    <p className="text-xs text-muted-foreground">Total Allocated Cost</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">
                      {formatCurrency(selectedMemberAccounting.totalAllocatedCost, sym)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Meal {formatCurrency(selectedMemberAccounting.mealCost, sym)} +
                      Shared {formatCurrency(selectedMemberAccounting.sharedCost, sym)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 p-4">
                    <p className="text-xs text-muted-foreground">
                      Total Credits (Deposits + Personal)
                    </p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(
                        selectedMemberAccounting.approvedContributionsNumber +
                          selectedMemberAccounting.personalExpensesPaidNumber,
                        sym
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Deposits{' '}
                      {formatCurrency(selectedMemberAccounting.approvedContributions, sym)}{' '}
                      + Personal{' '}
                      {formatCurrency(selectedMemberAccounting.personalExpensesPaid, sym)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 p-4">
                    <p className="text-xs text-muted-foreground">Final Net Balance</p>
                    <p
                      className={`mt-1 text-xl font-bold tabular-nums ${
                        selectedMemberAccounting.netBalanceNumber > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : selectedMemberAccounting.netBalanceNumber < 0
                            ? 'text-red-600 dark:text-red-400'
                            : ''
                      }`}
                    >
                      {formatCurrency(selectedMemberAccounting.netBalance, sym, {
                        signed: true,
                      })}
                    </p>
                    <div className="mt-1">
                      <SettlementBadge status={selectedMemberAccounting.settlementStatus} />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">
                      Personal Deposits ({personalCollections.length})
                    </h4>
                    <div className="rounded-xl border border-border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Method</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {personalCollections.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={4}
                                className="py-6 text-center text-xs text-muted-foreground"
                              >
                                No deposits in {period.label}
                              </TableCell>
                            </TableRow>
                          ) : (
                            personalCollections.map((c) => (
                              <TableRow key={c.id}>
                                <TableCell className="text-xs">
                                  {formatDisplayDate(c.collection_date)}
                                </TableCell>
                                <TableCell className="text-xs">
                                  {PAYMENT_METHOD_LABELS[c.payment_method]}
                                </TableCell>
                                <TableCell>
                                  <ApprovalBadge status={c.status} />
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {formatCurrency(c.amount, sym)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">
                      Purchases & Out-of-Pocket Bazar ({personalExpenses.length})
                    </h4>
                    <div className="rounded-xl border border-border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Expense</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {personalExpenses.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={4}
                                className="py-6 text-center text-xs text-muted-foreground"
                              >
                                No purchases recorded in {period.label}
                              </TableCell>
                            </TableRow>
                          ) : (
                            personalExpenses.map((e) => (
                              <TableRow key={e.id}>
                                <TableCell className="text-xs">
                                  {formatDisplayDate(e.purchase_date)}
                                </TableCell>
                                <TableCell className="text-xs font-medium">
                                  {e.title}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      e.payment_source === 'personal'
                                        ? 'info'
                                        : 'secondary'
                                    }
                                  >
                                    {e.payment_source === 'personal'
                                      ? 'Personal'
                                      : 'Common Fund'}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {formatCurrency(e.amount, sym)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>

                {/* Daily Meal Log & Shared Utility Bills (A-Z Preview) */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">
                      Daily Meal Log ({personalDailyMeals.length} active days)
                    </h4>
                    <div className="rounded-xl border border-border overflow-hidden max-h-72 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead className="text-right">B</TableHead>
                            <TableHead className="text-right">L</TableHead>
                            <TableHead className="text-right">D</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {personalDailyMeals.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="py-6 text-center text-xs text-muted-foreground"
                              >
                                No meals logged in {period.label}
                              </TableCell>
                            </TableRow>
                          ) : (
                            personalDailyMeals.map((d) => (
                              <TableRow key={d.date}>
                                <TableCell className="text-xs">
                                  {formatDisplayDate(d.date)}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {formatMeals(d.breakfast)}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {formatMeals(d.lunch)}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {formatMeals(d.dinner)}
                                </TableCell>
                                <TableCell className="text-right font-semibold text-xs tabular-nums">
                                  {formatMeals(d.total)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">
                      Shared Utility Bills Included ({houseSharedBills.length})
                    </h4>
                    <div className="rounded-xl border border-border overflow-hidden max-h-72 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Bill</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead className="text-right">House Bill</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {houseSharedBills.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={4}
                                className="py-6 text-center text-xs text-muted-foreground"
                              >
                                No shared utility bills in {period.label}
                              </TableCell>
                            </TableRow>
                          ) : (
                            houseSharedBills.map((e) => (
                              <TableRow key={e.id}>
                                <TableCell className="text-xs">
                                  {formatDisplayDate(e.purchase_date)}
                                </TableCell>
                                <TableCell className="text-xs font-medium">
                                  {e.title}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {e.category_name}
                                </TableCell>
                                <TableCell className="text-right font-semibold text-xs tabular-nums">
                                  {formatCurrency(e.amount, sym)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              </CardContent>
            )}
          </Card>
        </TabsContent>

        {/* 3. Meal Report */}
        <TabsContent value="meals">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Meal Consumption Report</CardTitle>
                <CardDescription>
                  Total house meals: {formatMeals(accounting.totalMeals)}
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportMealsCsv}>
                <Download className="h-4 w-4" /> Export Meals CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Meal Report Cards */}
              <div className="divide-y divide-border md:hidden">
                {accounting.members.map((m) => (
                  <div key={m.memberId} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm">{m.memberName}</p>
                      <p className="text-sm font-bold tabular-nums text-primary">
                        {formatCurrency(m.mealCost, sym)}
                      </p>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-secondary/40 p-2 text-center text-xs tabular-nums">
                      <div>
                        <p className="text-[10px] text-muted-foreground">Brkfst</p>
                        <p className="font-medium">{formatMeals(m.breakfastMeals)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Lunch</p>
                        <p className="font-medium">{formatMeals(m.lunchMeals)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Dinner</p>
                        <p className="font-medium">{formatMeals(m.dinnerMeals)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Total</p>
                        <p className="font-bold">{formatMeals(m.totalMeals)}</p>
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
                      <TableHead className="text-right">Breakfast</TableHead>
                      <TableHead className="text-right">Lunch</TableHead>
                      <TableHead className="text-right">Dinner</TableHead>
                      <TableHead className="text-right">Total Meals</TableHead>
                      <TableHead className="text-right">Meal Cost</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounting.members.map((m) => (
                      <TableRow key={m.memberId}>
                        <TableCell className="font-medium">{m.memberName}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMeals(m.breakfastMeals)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMeals(m.lunchMeals)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMeals(m.dinnerMeals)}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatMeals(m.totalMeals)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(m.mealCost, sym)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Grocery & Expense Report */}
        <TabsContent value="expenses">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Grocery & Expense Category Report</CardTitle>
                <CardDescription>
                  Approved total: {formatCurrency(accounting.totalExpenses, sym)}
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportExpensesCsv}>
                <Download className="h-4 w-4" /> Export Expenses CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Expense Category Cards */}
              <div className="divide-y divide-border md:hidden">
                {categorySummary.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No approved expenses in this period.
                  </p>
                ) : (
                  categorySummary.map((c) => (
                    <div key={c.categoryId} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: c.color }}
                          />
                          <p className="font-semibold text-sm truncate">
                            {c.categoryName}
                          </p>
                        </div>
                        <p className="text-sm font-bold tabular-nums shrink-0">
                          {formatCurrency(c.formattedAmount, sym)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant={c.isMealRelated ? 'info' : 'secondary'}>
                          {c.isMealRelated ? 'Meal-Eligible' : 'Shared Utility'}
                        </Badge>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {c.count} {c.count === 1 ? 'entry' : 'entries'} • {c.percentage}%
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Allocation</TableHead>
                      <TableHead className="text-right">Entries</TableHead>
                      <TableHead className="text-right">Share %</TableHead>
                      <TableHead className="text-right">Total Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categorySummary.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No approved expenses in this period.
                        </TableCell>
                      </TableRow>
                    ) : (
                      categorySummary.map((c) => (
                        <TableRow key={c.categoryId}>
                          <TableCell className="font-medium flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: c.color }}
                            />
                            {c.categoryName}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.isMealRelated ? 'info' : 'secondary'}>
                              {c.isMealRelated ? 'Meal-Eligible' : 'Shared Utility'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {c.count}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {c.percentage}%
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(c.formattedAmount, sym)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Collection Report */}
        <TabsContent value="collections">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Money Collection Report</CardTitle>
                <CardDescription>
                  Approved collections:{' '}
                  {formatCurrency(accounting.totalApprovedContributions, sym)}
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportCollectionsCsv}>
                <Download className="h-4 w-4" /> Export Collections CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {/* Mobile Collection Report Cards */}
              <div className="divide-y divide-border md:hidden">
                {collections.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No collection records in this period.
                  </p>
                ) : (
                  collections.map((c) => (
                    <div key={c.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {c.member_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDisplayDate(c.collection_date)} •{' '}
                            {PAYMENT_METHOD_LABELS[c.payment_method]}
                          </p>
                        </div>
                        <p className="text-sm font-bold tabular-nums shrink-0 text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(c.amount, sym)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <ApprovalBadge status={c.status} />
                        {c.transaction_ref && (
                          <span className="font-mono text-[11px] text-muted-foreground truncate">
                            Ref: {c.transaction_ref}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Member</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Ref</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {collections.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No collection records in this period.
                        </TableCell>
                      </TableRow>
                    ) : (
                      collections.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="text-xs">
                            {formatDisplayDate(c.collection_date)}
                          </TableCell>
                          <TableCell className="font-medium">{c.member_name}</TableCell>
                          <TableCell>
                            {PAYMENT_METHOD_LABELS[c.payment_method]}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {c.transaction_ref || '—'}
                          </TableCell>
                          <TableCell>
                            <ApprovalBadge status={c.status} />
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(c.amount, sym)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Previous Month Comparison */}
        <TabsContent value="comparison">
          <Card>
            <CardHeader>
              <CardTitle>Previous Month Comparison</CardTitle>
              <CardDescription>
                {previousDataset
                  ? `Comparing ${period.label} against ${previousDataset.period.label}`
                  : 'No earlier monthly period exists yet to compare against.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {!previousDataset ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Once you have at least two monthly periods, Hishably automatically
                  generates month-over-month expense, meal, and meal-rate variance
                  analysis here.
                </p>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Metric</TableHead>
                        <TableHead className="text-right">
                          {previousDataset.period.label}
                        </TableHead>
                        <TableHead className="text-right">{period.label}</TableHead>
                        <TableHead className="text-right">Change</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-medium">Total Expenses</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(previousDataset.accounting.totalExpenses, sym)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(accounting.totalExpenses, sym)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaPill
                            current={accounting.totalExpensesNumber}
                            previous={previousDataset.accounting.totalExpensesNumber}
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">
                          Meal-Eligible Bazar
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(
                            previousDataset.accounting.mealEligibleExpenses,
                            sym
                          )}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(accounting.mealEligibleExpenses, sym)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaPill
                            current={accounting.mealEligibleExpensesNumber}
                            previous={
                              previousDataset.accounting.mealEligibleExpensesNumber
                            }
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Total Meals</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMeals(previousDataset.accounting.totalMeals)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatMeals(accounting.totalMeals)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaPill
                            current={accounting.totalMeals}
                            previous={previousDataset.accounting.totalMeals}
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Meal Rate</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {previousDataset.accounting.mealRateDisplay}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {accounting.mealRateDisplay}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaPill
                            current={accounting.mealRateNumber ?? 0}
                            previous={previousDataset.accounting.mealRateNumber ?? 0}
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">
                          Total Approved Collections
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(
                            previousDataset.accounting.totalApprovedContributions,
                            sym
                          )}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCurrency(accounting.totalApprovedContributions, sym)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeltaPill
                            current={accounting.totalApprovedContributionsNumber}
                            previous={
                              previousDataset.accounting.totalApprovedContributionsNumber
                            }
                          />
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>

                  <PeriodTrendChart
                    currencySymbol={sym}
                    data={[
                      {
                        label: previousDataset.period.label,
                        totalExpenses: previousDataset.accounting.totalExpensesNumber,
                        totalCollections:
                          previousDataset.accounting.totalApprovedContributionsNumber,
                        mealRate: previousDataset.accounting.mealRateNumber ?? 0,
                      },
                      {
                        label: period.label,
                        totalExpenses: accounting.totalExpensesNumber,
                        totalCollections: accounting.totalApprovedContributionsNumber,
                        mealRate: accounting.mealRateNumber ?? 0,
                      },
                    ]}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
