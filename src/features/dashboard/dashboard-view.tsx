import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Download,
  Landmark,
  Plus,
  ShoppingBasket,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { AuthHouseContext } from '@/types/member.types';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/date';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';
import { StatCard } from '@/components/shared/stat-card';
import {
  ApprovalBadge,
  SettlementBadge,
} from '@/components/shared/status-badge';
import { PageHeader, PeriodLockBanner } from '@/components/shared/page-header';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CollectionVsExpenseChart,
  MealConsumptionChart,
  MonthlyExpenseChart,
} from '@/components/charts/financial-charts';

interface DashboardViewProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
}

export function DashboardView({ ctx, dataset }: DashboardViewProps) {
  const { accounting, period, expenses, collections, groceryContributors } = dataset;
  const sym = ctx.house.currency_symbol;

  const pendingPayMembers = accounting.members
    .filter((m) => m.settlementStatus === 'to_pay')
    .sort((a, b) => b.amountToPayNumber - a.amountToPayNumber);

  const receiveMembers = accounting.members
    .filter((m) => m.settlementStatus === 'to_receive')
    .sort((a, b) => b.amountToReceiveNumber - a.amountToReceiveNumber);

  // Build unified recent transactions feed (latest 8 expenses & collections)
  const recentTransactions = [
    ...expenses.map((e) => ({
      id: `exp-${e.id}`,
      type: 'expense' as const,
      date: e.purchase_date,
      createdAt: e.created_at,
      title: e.title,
      subtitle: `${e.category_name} • ${
        e.payment_source === 'common_fund'
          ? `Common Fund (bought by ${e.purchased_by_name})`
          : `Personal paid by ${e.paid_by_name ?? e.purchased_by_name}`
      }`,
      amount: e.amount,
      status: e.status,
    })),
    ...collections.map((c) => ({
      id: `col-${c.id}`,
      type: 'collection' as const,
      date: c.collection_date,
      createdAt: c.created_at,
      title: `${c.member_name} Deposit`,
      subtitle: `${PAYMENT_METHOD_LABELS[c.payment_method]}${
        c.transaction_ref ? ` • Ref: ${c.transaction_ref}` : ''
      }`,
      amount: c.amount,
      status: c.status,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Financial Dashboard – ${period.label}`}
        description={`Live PostgreSQL ledger for ${ctx.house.name}. All calculations update automatically from approved records.`}
        actions={
          period.status === 'open' ? (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href="/meals">
                  <Utensils className="h-4 w-4" />
                  Log Meals
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/expenses">
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/collections">
                  <Wallet className="h-4 w-4" />
                  Record Payment
                </Link>
              </Button>
            </>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href="/reports">View Final Statement</Link>
            </Button>
          )
        }
      />

      {period.status === 'closed' && (
        <PeriodLockBanner periodLabel={period.label} isAdmin={ctx.isAdmin} />
      )}

      {/* 6 Primary Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Total Bazar & House Expense"
          value={formatCurrency(accounting.totalExpenses, sym)}
          subtitle={`Meal Bazar: ${formatCurrency(accounting.mealEligibleExpenses, sym)} • Shared: ${formatCurrency(accounting.sharedExpenses, sym)}`}
          icon={<ShoppingBasket className="h-4 w-4" />}
          tone="primary"
        />
        <StatCard
          title="Total Meals"
          value={formatMeals(accounting.totalMeals)}
          subtitle={`B: ${formatMeals(accounting.totalBreakfastMeals)} • L: ${formatMeals(accounting.totalLunchMeals)} • D: ${formatMeals(accounting.totalDinnerMeals)}`}
          icon={<Utensils className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          title="Current Meal Rate"
          value={accounting.mealRateDisplay}
          subtitle={
            accounting.mealRateExact
              ? `Exact rate: ${sym} ${accounting.mealRateExact} / meal`
              : 'Add meal entries to calculate rate'
          }
          icon={<Calculator className="h-4 w-4" />}
          tone="primary"
        />
        <StatCard
          title="Total Money Collected"
          value={formatCurrency(accounting.totalApprovedContributions, sym)}
          subtitle={
            accounting.pendingCollectionsCount > 0
              ? `${accounting.pendingCollectionsCount} pending (${formatCurrency(accounting.pendingCollectionsAmount, sym)})`
              : 'All recorded collections approved'
          }
          icon={<Wallet className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Remaining House Balance"
          value={formatCurrency(accounting.remainingCommonFundBalance, sym)}
          subtitle={`Collections minus ${formatCurrency(accounting.commonFundExpenses, sym)} paid from common fund`}
          icon={<Landmark className="h-4 w-4" />}
          tone={
            accounting.remainingCommonFundBalanceNumber >= 0 ? 'positive' : 'negative'
          }
        />
        <StatCard
          title="Total Active Members"
          value={String(accounting.activeMemberCount)}
          subtitle={`${accounting.participatingMemberCount} member(s) in ${period.label} settlement`}
          icon={<Users className="h-4 w-4" />}
          tone="default"
        />
      </div>

      {/* Sections 1, 2, 3: Interactive Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Expense Trend</CardTitle>
            <CardDescription>
              Daily approved meal-eligible bazar vs shared utility costs
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyExpenseChart
              data={dataset.dailyExpenseSeries}
              currencySymbol={sym}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Meal Consumption Overview</CardTitle>
            <CardDescription>
              Daily Breakfast, Lunch, and Dinner meal totals across the house
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MealConsumptionChart data={dataset.dailyMealSeries} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Collection vs Expense Breakdown</CardTitle>
            <CardDescription>
              Compares approved deposits against common-fund and personal out-of-pocket spending
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CollectionVsExpenseChart
              collections={accounting.totalApprovedContributionsNumber}
              commonFundExpenses={accounting.commonFundExpensesNumber}
              personalExpenses={accounting.personalExpensesNumber}
              totalExpenses={accounting.totalExpensesNumber}
              currencySymbol={sym}
            />
          </CardContent>
        </Card>

        {/* Section 6: Top Grocery Contributors */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Top Grocery Contributors</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </div>
            <CardDescription>
              Personal pocket spending & bazar trips this month
            </CardDescription>
          </CardHeader>
          <CardContent>
            {groceryContributors.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No approved bazar purchases yet.
              </p>
            ) : (
              <div className="space-y-3">
                {groceryContributors.slice(0, 6).map((c, idx) => (
                  <div
                    key={c.memberId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        <span className="mr-1.5 text-xs font-mono text-muted-foreground">
                          #{idx + 1}
                        </span>
                        {c.memberName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c.tripCount} purchase{c.tripCount === 1 ? '' : 's'} • Common
                        fund: {formatCurrency(c.commonFundPurchased, sym)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold tabular-nums text-primary">
                        {formatCurrency(c.personalSpent, sym)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">personal</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sections 7 & 8: Pending Payments vs Members Who Will Receive */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-red-600 dark:text-red-400">
                Members with Pending Payments
              </CardTitle>
              <CardDescription>
                Negative net balance — total receivable:{' '}
                <strong className="text-foreground tabular-nums">
                  {formatCurrency(accounting.totalReceivables, sym)}
                </strong>
              </CardDescription>
            </div>
            <Badge variant="negative">{pendingPayMembers.length}</Badge>
          </CardHeader>
          <CardContent>
            {pendingPayMembers.length === 0 ? (
              <div className="flex items-center gap-2 py-6 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                No members currently owe money for {period.label}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingPayMembers.map((m) => (
                  <div
                    key={m.memberId}
                    className="flex items-center justify-between rounded-lg border border-red-200/70 bg-red-50/40 px-3.5 py-2.5 dark:border-red-900/50 dark:bg-red-950/20"
                  >
                    <div>
                      <p className="text-sm font-medium">{m.memberName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatMeals(m.totalMeals)} meals • Cost{' '}
                        {formatCurrency(m.totalAllocatedCost, sym)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                        Pay {formatCurrency(m.amountToPay, sym)}
                      </p>
                      {m.isPaidSettled && (
                        <span className="text-[11px] text-emerald-600">Marked Settled</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-emerald-700 dark:text-emerald-400">
                Members Who Will Receive Money
              </CardTitle>
              <CardDescription>
                Positive net balance — total payable:{' '}
                <strong className="text-foreground tabular-nums">
                  {formatCurrency(accounting.totalPayables, sym)}
                </strong>
              </CardDescription>
            </div>
            <Badge variant="positive">{receiveMembers.length}</Badge>
          </CardHeader>
          <CardContent>
            {receiveMembers.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                No members are due a refund for {period.label}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {receiveMembers.map((m) => (
                  <div
                    key={m.memberId}
                    className="flex items-center justify-between rounded-lg border border-emerald-200/70 bg-emerald-50/40 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                  >
                    <div>
                      <p className="text-sm font-medium">{m.memberName}</p>
                      <p className="text-xs text-muted-foreground">
                        Contributed {formatCurrency(m.approvedContributions, sym)} +
                        Personal {formatCurrency(m.personalExpensesPaid, sym)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        Receive {formatCurrency(m.amountToReceive, sym)}
                      </p>
                      {m.isPaidSettled && (
                        <span className="text-[11px] text-emerald-600">Marked Settled</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section 5: Member-wise Financial Summary */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Member-Wise Financial Summary</CardTitle>
            <CardDescription>
              Exact decimal settlement for every member in {period.label}
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/accounting">Open Accounting Breakdown</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Card List */}
          <div className="divide-y divide-border md:hidden">
            {accounting.members.map((m) => (
              <div key={m.memberId} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">
                      {m.memberName}
                      {m.memberId === ctx.currentMember.id && (
                        <Badge variant="info" className="ml-1.5 text-[10px]">
                          You
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatMeals(m.totalMeals)} meals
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
                    <span className="text-muted-foreground block">Meal + Shared</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(m.totalAllocatedCost, sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Deposit + Personal</span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(
                        m.approvedContributionsNumber + m.personalExpensesPaidNumber,
                        sym
                      )}
                    </span>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <a
                      href={`/api/reports/export?periodId=${period.id}&type=member&memberId=${m.memberId}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download A-Z CSV
                    </a>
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
                  <TableHead className="text-right">Shared Cost</TableHead>
                  <TableHead className="text-right">Total Cost</TableHead>
                  <TableHead className="text-right">Contributed</TableHead>
                  <TableHead className="text-right">Personal Paid</TableHead>
                  <TableHead className="text-right">Net Balance</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                  <TableHead className="text-right">A-Z CSV</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounting.members.map((m) => (
                  <TableRow key={m.memberId}>
                    <TableCell className="font-medium">
                      {m.memberName}
                      {m.memberId === ctx.currentMember.id && (
                        <Badge variant="info" className="ml-2 text-[10px]">
                          You
                        </Badge>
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
                      <SettlementBadge status={m.settlementStatus} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="ghost">
                        <a
                          href={`/api/reports/export?periodId=${period.id}&type=member&memberId=${m.memberId}`}
                          title={`Download A-Z CSV for ${m.memberName}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Section 4: Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>
              Latest bazar expenses and money collections in {period.label}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/expenses">All Expenses</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/collections">All Collections</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {recentTransactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No transactions recorded yet for {period.label}.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        tx.type === 'collection'
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                          : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                      }`}
                    >
                      {tx.type === 'collection' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{tx.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2 sm:truncate">
                        {formatDisplayDate(tx.date)} • {tx.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0 shrink-0">
                    <ApprovalBadge status={tx.status} />
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        tx.type === 'collection'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-foreground'
                      }`}
                    >
                      {tx.type === 'collection' ? '+' : '-'}
                      {formatCurrency(tx.amount, sym)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
