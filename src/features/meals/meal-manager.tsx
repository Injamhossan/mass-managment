'use client';

import { useMemo, useState, useTransition } from 'react';
import { addDays, format, parseISO, startOfWeek, subDays } from 'date-fns';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  Save,
  Trash2,
  Utensils,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PeriodFullDataset } from '@/lib/data/queries';
import type { AuthHouseContext } from '@/types/member.types';
import type { MealQuantity, MealType } from '@/types/database.types';
import {
  deleteMealEntryAction,
  saveBulkDailyMealsAction,
} from '@/actions/meal.actions';
import { clampDateToPeriod, formatDisplayDate, getPeriodDays } from '@/lib/date';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { cn, MEAL_QUANTITIES } from '@/lib/utils';
import { PageHeader, PeriodLockBanner } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

interface MealManagerProps {
  ctx: AuthHouseContext;
  dataset: PeriodFullDataset;
  defaultDate: string;
}

type DayDraftMap = Record<
  string,
  { breakfast: MealQuantity; lunch: MealQuantity; dinner: MealQuantity; note: string }
>;

export function MealManager({ ctx, dataset, defaultDate }: MealManagerProps) {
  const { period, members, meals, accounting } = dataset;
  const isClosed = period.status === 'closed';
  const sym = ctx.house.currency_symbol;

  const [activeTab, setActiveTab] = useState('daily');
  const [selectedDate, setSelectedDate] = useState(() =>
    clampDateToPeriod(defaultDate, period)
  );
  const [isPending, startTransition] = useTransition();

  // History filters
  const [filterMember, setFilterMember] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterDateFrom, setFilterDateFrom] = useState(period.start_date);
  const [filterDateTo, setFilterDateTo] = useState(period.end_date);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  // Build quick lookup map: `${memberId}__${date}__${type}` => quantity
  const mealLookup = useMemo(() => {
    const map = new Map<string, { quantity: MealQuantity; note: string; id: string }>();
    for (const m of meals) {
      map.set(`${m.member_id}__${m.meal_date}__${m.meal_type}`, {
        quantity: Number(m.quantity) as MealQuantity,
        note: m.note ?? '',
        id: m.id,
      });
    }
    return map;
  }, [meals]);

  const [localEdits, setLocalEdits] = useState<DayDraftMap>({});

  const getRowForMember = (memberId: string) => {
    const key = `${selectedDate}__${memberId}`;
    if (localEdits[key]) return localEdits[key];
    const b = mealLookup.get(`${memberId}__${selectedDate}__breakfast`);
    const l = mealLookup.get(`${memberId}__${selectedDate}__lunch`);
    const d = mealLookup.get(`${memberId}__${selectedDate}__dinner`);
    return {
      breakfast: b?.quantity ?? (0 as MealQuantity),
      lunch: l?.quantity ?? (0 as MealQuantity),
      dinner: d?.quantity ?? (0 as MealQuantity),
      note: b?.note || l?.note || d?.note || '',
    };
  };

  const setSlot = (memberId: string, mealType: MealType, qty: MealQuantity) => {
    const key = `${selectedDate}__${memberId}`;
    const current = getRowForMember(memberId);
    setLocalEdits((prev) => ({
      ...prev,
      [key]: {
        ...current,
        [mealType]: qty,
      },
    }));
  };

  const shiftDate = (days: number) => {
    const current = parseISO(selectedDate);
    const next = days > 0 ? addDays(current, days) : subDays(current, Math.abs(days));
    const nextIso = format(next, 'yyyy-MM-dd');
    if (nextIso < period.start_date || nextIso > period.end_date) {
      toast.info(`Date stays inside ${period.label}`);
      return;
    }
    setSelectedDate(nextIso);
  };

  const handleSaveDaily = () => {
    if (isClosed) return;
    const rows = activeMembers
      .filter((m) => ctx.isAdmin || m.id === ctx.currentMember.id)
      .map((m) => {
        const row = getRowForMember(m.id);
        return {
          memberId: m.id,
          breakfast: row.breakfast,
          lunch: row.lunch,
          dinner: row.dinner,
          note: row.note,
        };
      });

    startTransition(async () => {
      const res = await saveBulkDailyMealsAction({
        periodId: period.id,
        mealDate: selectedDate,
        rows,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to save meals');
        return;
      }
      setLocalEdits((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          if (key.startsWith(`${selectedDate}__`)) {
            delete next[key];
          }
        }
        return next;
      });
      toast.success(res.message ?? 'Daily meals saved');
    });
  };

  const handleDeleteEntry = (entryId: string) => {
    if (!window.confirm('Delete this meal entry?')) return;
    startTransition(async () => {
      const res = await deleteMealEntryAction(entryId);
      if (!res.success) toast.error(res.error ?? 'Could not delete entry');
      else toast.success('Meal entry deleted');
    });
  };

  // Weekly overview days (Mon–Sun week containing selectedDate, clipped to period)
  const weekDays = useMemo(() => {
    const start = startOfWeek(parseISO(selectedDate), { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) =>
      format(addDays(start, i), 'yyyy-MM-dd')
    ).filter((d) => d >= period.start_date && d <= period.end_date);
  }, [selectedDate, period.start_date, period.end_date]);

  // Calendar days for period
  const calendarDays = useMemo(() => getPeriodDays(period), [period]);
  const firstDayOffset = useMemo(() => {
    if (calendarDays.length === 0) return 0;
    const dayOfWeek = parseISO(calendarDays[0]).getDay(); // 0=Sun..6=Sat
    return (dayOfWeek + 6) % 7; // Convert to Mon=0..Sun=6
  }, [calendarDays]);

  const dailyTotalsMap = useMemo(() => {
    const map = new Map<string, { houseTotal: number; myTotal: number }>();
    for (const m of meals) {
      const qty = Number(m.quantity);
      if (qty <= 0) continue;
      const prev = map.get(m.meal_date) ?? { houseTotal: 0, myTotal: 0 };
      prev.houseTotal = Number((prev.houseTotal + qty).toFixed(1));
      if (m.member_id === ctx.currentMember.id) {
        prev.myTotal = Number((prev.myTotal + qty).toFixed(1));
      }
      map.set(m.meal_date, prev);
    }
    return map;
  }, [meals, ctx.currentMember.id]);

  // Filtered entry history
  const filteredHistory = useMemo(() => {
    return meals.filter((entry) => {
      if (Number(entry.quantity) === 0) return false;
      if (filterMember !== 'all' && entry.member_id !== filterMember) return false;
      if (filterType !== 'all' && entry.meal_type !== filterType) return false;
      if (filterDateFrom && entry.meal_date < filterDateFrom) return false;
      if (filterDateTo && entry.meal_date > filterDateTo) return false;
      return true;
    });
  }, [meals, filterMember, filterType, filterDateFrom, filterDateTo]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Meal Management – ${period.label}`}
        description={
          ctx.isAdmin
            ? 'Record and edit daily Breakfast, Lunch, and Dinner meals for all house members.'
            : 'Update your own daily meal quantities and inspect the full house meal log.'
        }
      />

      {isClosed && (
        <PeriodLockBanner periodLabel={period.label} isAdmin={ctx.isAdmin} />
      )}

      {/* Top KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Monthly Meals"
          value={formatMeals(accounting.totalMeals)}
          subtitle="Across all members"
          icon={<Utensils className="h-4 w-4" />}
          tone="primary"
        />
        <StatCard
          title="Breakfast / Lunch / Dinner"
          value={`${formatMeals(accounting.totalBreakfastMeals)} / ${formatMeals(accounting.totalLunchMeals)} / ${formatMeals(accounting.totalDinnerMeals)}`}
          subtitle="Monthly category split"
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          title="Current Meal Rate"
          value={accounting.mealRateDisplay}
          subtitle={
            accounting.mealRateExact
              ? `Exact: ${sym} ${accounting.mealRateExact}`
              : 'Log meals to compute rate'
          }
          icon={<Utensils className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Your Meals This Month"
          value={formatMeals(
            accounting.members.find((m) => m.memberId === ctx.currentMember.id)
              ?.totalMeals ?? 0
          )}
          subtitle={`Est. cost: ${formatCurrency(
            accounting.members.find((m) => m.memberId === ctx.currentMember.id)
              ?.mealCost ?? 0,
            sym
          )}`}
          icon={<History className="h-4 w-4" />}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="daily">Daily Entry</TabsTrigger>
          <TabsTrigger value="weekly">Weekly Overview</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Summary</TabsTrigger>
          <TabsTrigger value="calendar">Calendar View</TabsTrigger>
          <TabsTrigger value="history">Entry History</TabsTrigger>
        </TabsList>

        {/* 1. DAILY MEAL ENTRY */}
        <TabsContent value="daily">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Daily Meal Sheet – {formatDisplayDate(selectedDate)}</CardTitle>
                <CardDescription>
                  Select 0, 0.5, 1, 1.5, or 2 per meal. Duplicates are automatically
                  prevented by updating the existing slot.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => shiftDate(-1)}
                  aria-label="Previous day"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Input
                  type="date"
                  className="w-[155px]"
                  min={period.start_date}
                  max={period.end_date}
                  value={selectedDate}
                  onChange={(e) =>
                    e.target.value &&
                    setSelectedDate(clampDateToPeriod(e.target.value, period))
                  }
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => shiftDate(1)}
                  aria-label="Next day"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {!isClosed && (
                  <Button onClick={handleSaveDaily} disabled={isPending}>
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Day
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Breakfast</TableHead>
                    <TableHead>Lunch</TableHead>
                    <TableHead>Dinner</TableHead>
                    <TableHead className="text-right">Day Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeMembers.map((member) => {
                    const row = getRowForMember(member.id);
                    const canEditRow =
                      !isClosed &&
                      (ctx.isAdmin || member.id === ctx.currentMember.id);
                    const daySum = Number(
                      (row.breakfast + row.lunch + row.dinner).toFixed(1)
                    );

                    return (
                      <TableRow key={member.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          {member.display_name}
                          {member.id === ctx.currentMember.id && (
                            <Badge variant="info" className="ml-2 text-[10px]">
                              You
                            </Badge>
                          )}
                        </TableCell>
                        {(['breakfast', 'lunch', 'dinner'] as const).map((type) => (
                          <TableCell key={type}>
                            <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
                              {MEAL_QUANTITIES.map((qty) => {
                                const selected = row[type] === qty;
                                return (
                                  <button
                                    key={qty}
                                    type="button"
                                    disabled={!canEditRow}
                                    onClick={() => setSlot(member.id, type, qty)}
                                    className={cn(
                                      'min-w-[34px] rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed',
                                      selected
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground disabled:opacity-60'
                                    )}
                                  >
                                    {qty}
                                  </button>
                                );
                              })}
                            </div>
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatMeals(daySum)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. WEEKLY OVERVIEW */}
        <TabsContent value="weekly">
          <Card>
            <CardHeader>
              <CardTitle>Weekly Meal Matrix</CardTitle>
              <CardDescription>
                Daily meal totals per member for the week of{' '}
                {formatDisplayDate(selectedDate)}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    {weekDays.map((day) => (
                      <TableHead key={day} className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(day);
                            setActiveTab('daily');
                          }}
                          className="hover:text-primary cursor-pointer"
                        >
                          {format(parseISO(day), 'EEE dd')}
                        </button>
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Week Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeMembers.map((member) => {
                    let weekTotal = 0;
                    return (
                      <TableRow key={member.id}>
                        <TableCell className="font-medium">
                          {member.display_name}
                        </TableCell>
                        {weekDays.map((day) => {
                          const b = mealLookup.get(`${member.id}__${day}__breakfast`)?.quantity ?? 0;
                          const l = mealLookup.get(`${member.id}__${day}__lunch`)?.quantity ?? 0;
                          const d = mealLookup.get(`${member.id}__${day}__dinner`)?.quantity ?? 0;
                          const sum = Number((b + l + d).toFixed(1));
                          weekTotal = Number((weekTotal + sum).toFixed(1));
                          return (
                            <TableCell
                              key={day}
                              className="text-center tabular-nums text-xs"
                            >
                              {sum > 0 ? (
                                <span className="inline-flex flex-col items-center">
                                  <strong className="text-sm text-foreground">
                                    {formatMeals(sum)}
                                  </strong>
                                  <span className="text-[10px] text-muted-foreground">
                                    {b}/{l}/{d}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-muted-foreground/50">—</span>
                              )}
                            </TableCell>
                          );
                        })}
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatMeals(weekTotal)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. MONTHLY SUMMARY */}
        <TabsContent value="monthly">
          <Card>
            <CardHeader>
              <CardTitle>Member-Wise Monthly Meal Totals</CardTitle>
              <CardDescription>
                Complete meal consumption breakdown and allocated meal cost for{' '}
                {period.label}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead className="text-right">Breakfast</TableHead>
                    <TableHead className="text-right">Lunch</TableHead>
                    <TableHead className="text-right">Dinner</TableHead>
                    <TableHead className="text-right">Total Meals</TableHead>
                    <TableHead className="text-right">Share %</TableHead>
                    <TableHead className="text-right">Meal Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounting.members.map((m) => {
                    const share =
                      accounting.totalMeals > 0
                        ? ((m.totalMeals / accounting.totalMeals) * 100).toFixed(1)
                        : '0.0';
                    return (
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
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {share}%
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-primary">
                          {formatCurrency(m.mealCost, sym)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. CALENDAR VIEW */}
        <TabsContent value="calendar">
          <Card>
            <CardHeader>
              <CardTitle>Meal Calendar – {period.label}</CardTitle>
              <CardDescription>
                Click any date to jump directly to editing that day&apos;s meal entries.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-muted-foreground mb-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: firstDayOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-20 rounded-lg bg-secondary/20" />
                ))}
                {calendarDays.map((day) => {
                  const info = dailyTotalsMap.get(day);
                  const isSelected = day === selectedDate;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        setSelectedDate(day);
                        setActiveTab('daily');
                      }}
                      className={cn(
                        'flex h-20 flex-col justify-between rounded-xl border p-2 text-left transition-colors cursor-pointer hover:border-primary',
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border bg-card'
                      )}
                    >
                      <span className="text-xs font-semibold">
                        {Number(day.slice(8, 10))}
                      </span>
                      {info ? (
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-primary tabular-nums">
                            {formatMeals(info.houseTotal)} meals
                          </p>
                          <p className="text-[10px] text-muted-foreground tabular-nums">
                            You: {formatMeals(info.myTotal)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/60">
                          No logs
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. ENTRY HISTORY */}
        <TabsContent value="history">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>Meal Entry History ({filteredHistory.length})</CardTitle>
                  <CardDescription>
                    Filter by member, meal category, or date range
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={filterMember} onValueChange={setFilterMember}>
                    <SelectTrigger className="w-[155px]">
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
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger className="w-[135px]">
                      <SelectValue placeholder="Meal Type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Meals</SelectItem>
                      <SelectItem value="breakfast">Breakfast</SelectItem>
                      <SelectItem value="lunch">Lunch</SelectItem>
                      <SelectItem value="dinner">Dinner</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="date"
                    className="w-[140px]"
                    value={filterDateFrom}
                    onChange={(e) => setFilterDateFrom(e.target.value)}
                  />
                  <Input
                    type="date"
                    className="w-[140px]"
                    value={filterDateTo}
                    onChange={(e) => setFilterDateTo(e.target.value)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Member</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead>Note</TableHead>
                    {!isClosed && <TableHead className="text-right">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        No meal records match your filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHistory.map((entry) => {
                      const canDelete =
                        !isClosed &&
                        (ctx.isAdmin || entry.member_id === ctx.currentMember.id);
                      return (
                        <TableRow key={entry.id}>
                          <TableCell className="whitespace-nowrap">
                            {formatDisplayDate(entry.meal_date)}
                          </TableCell>
                          <TableCell className="font-medium">
                            {entry.member_name}
                          </TableCell>
                          <TableCell className="capitalize">
                            <Badge variant="secondary">{entry.meal_type}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums">
                            {formatMeals(entry.quantity)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                            {entry.note || '—'}
                          </TableCell>
                          {!isClosed && (
                            <TableCell className="text-right">
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={isPending}
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  title="Delete meal entry"
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
