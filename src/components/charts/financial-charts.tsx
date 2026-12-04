'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DailyExpensePoint,
  DailyMealPoint,
} from '@/lib/calculations/accounting-engine';
import type { CategoryExpenseSummary } from '@/types/expense.types';
import { formatCurrency } from '@/lib/currency';

// Apple Human Interface Guidelines system chart colors
const APPLE_CHART = {
  blue: '#0071e3',
  teal: '#30b0c7',
  green: '#34c759',
  orange: '#ff9500',
  red: '#ff3b30',
  indigo: '#5856d6',
};

const APPLE_TOOLTIP_STYLE = {
  backgroundColor: 'var(--popover)',
  borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
  borderRadius: 14,
  boxShadow: '0 12px 32px -8px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06)',
  fontSize: 12,
  padding: '8px 12px',
};

export function MonthlyExpenseChart({
  data,
  currencySymbol,
}: {
  data: DailyExpensePoint[];
  currencySymbol: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        No approved expenses recorded in this period yet.
      </div>
    );
  }

  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="mealExpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={APPLE_CHART.blue} stopOpacity={0.28} />
              <stop offset="95%" stopColor={APPLE_CHART.blue} stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="sharedExpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={APPLE_CHART.indigo} stopOpacity={0.24} />
              <stop offset="95%" stopColor={APPLE_CHART.indigo} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="var(--border)"
            strokeOpacity={0.65}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip
            contentStyle={APPLE_TOOLTIP_STYLE}
            formatter={(val, name) => [
              formatCurrency(Number(val ?? 0), currencySymbol),
              name === 'mealExpense' ? 'Meal Bazar' : 'Shared Utility',
            ]}
          />
          <Legend
            wrapperStyle={{ fontSize: 12 }}
            formatter={(value: string) =>
              value === 'mealExpense' ? 'Meal-Eligible Bazar' : 'Shared Utilities'
            }
          />
          <Area
            type="monotone"
            dataKey="mealExpense"
            stackId="1"
            stroke={APPLE_CHART.blue}
            strokeWidth={2}
            fill="url(#mealExpGrad)"
          />
          <Area
            type="monotone"
            dataKey="sharedExpense"
            stackId="1"
            stroke={APPLE_CHART.indigo}
            strokeWidth={2}
            fill="url(#sharedExpGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MealConsumptionChart({ data }: { data: DailyMealPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        No meal entries logged in this period yet.
      </div>
    );
  }

  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="var(--border)"
            strokeOpacity={0.65}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
            width={40}
          />
          <Tooltip contentStyle={APPLE_TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="breakfast"
            name="Breakfast"
            stackId="a"
            fill={APPLE_CHART.orange}
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="lunch"
            name="Lunch"
            stackId="a"
            fill={APPLE_CHART.blue}
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="dinner"
            name="Dinner"
            stackId="a"
            fill={APPLE_CHART.teal}
            radius={[5, 5, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CollectionVsExpenseChart({
  collections,
  commonFundExpenses,
  personalExpenses,
  totalExpenses,
  currencySymbol,
}: {
  collections: number;
  commonFundExpenses: number;
  personalExpenses: number;
  totalExpenses: number;
  currencySymbol: string;
}) {
  const data = [
    { name: 'Collected', amount: collections, color: APPLE_CHART.green },
    { name: 'Common Fund', amount: commonFundExpenses, color: APPLE_CHART.blue },
    { name: 'Personal Paid', amount: personalExpenses, color: APPLE_CHART.indigo },
    { name: 'Total Expenses', amount: totalExpenses, color: APPLE_CHART.red },
  ];

  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="var(--border)"
            strokeOpacity={0.65}
            vertical={false}
          />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            contentStyle={APPLE_TOOLTIP_STYLE}
            formatter={(val) => [formatCurrency(Number(val ?? 0), currencySymbol), 'Amount']}
          />
          <Bar dataKey="amount" radius={[8, 8, 0, 0]} maxBarSize={48}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBreakdownChart({
  data,
  currencySymbol,
}: {
  data: CategoryExpenseSummary[];
  currencySymbol: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center text-sm text-muted-foreground">
        No categorized approved expenses yet.
      </div>
    );
  }

  return (
    <div className="h-52 sm:h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="totalAmount"
            nameKey="categoryName"
            cx="50%"
            cy="50%"
            innerRadius={54}
            outerRadius={84}
            paddingAngle={2}
            strokeWidth={0}
          >
            {data.map((entry) => (
              <Cell key={entry.categoryId} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={APPLE_TOOLTIP_STYLE}
            formatter={(val, name) => [
              formatCurrency(Number(val ?? 0), currencySymbol),
              String(name ?? ''),
            ]}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PeriodTrendChart({
  data,
  currencySymbol,
}: {
  data: Array<{
    label: string;
    totalExpenses: number;
    totalCollections: number;
    mealRate: number;
  }>;
  currencySymbol: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Historical trend will appear as monthly periods accumulate.
      </div>
    );
  }

  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="var(--border)"
            strokeOpacity={0.65}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            contentStyle={APPLE_TOOLTIP_STYLE}
            formatter={(val, name) => [
              formatCurrency(Number(val ?? 0), currencySymbol),
              String(name ?? ''),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="totalExpenses"
            name="Total Expenses"
            fill={APPLE_CHART.blue}
            radius={[8, 8, 0, 0]}
            maxBarSize={38}
          />
          <Bar
            dataKey="totalCollections"
            name="Total Collections"
            fill={APPLE_CHART.green}
            radius={[8, 8, 0, 0]}
            maxBarSize={38}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
