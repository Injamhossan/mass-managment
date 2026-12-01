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
              <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="sharedExpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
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
            contentStyle={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)',
              borderRadius: 10,
              fontSize: 12,
            }}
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
            stroke="#2563eb"
            strokeWidth={2}
            fill="url(#mealExpGrad)"
          />
          <Area
            type="monotone"
            dataKey="sharedExpense"
            stackId="1"
            stroke="#7c3aed"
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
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
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)',
              borderRadius: 10,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="breakfast" name="Breakfast" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
          <Bar dataKey="lunch" name="Lunch" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
          <Bar dataKey="dinner" name="Dinner" stackId="a" fill="#0d9488" radius={[4, 4, 0, 0]} />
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
    { name: 'Collected', amount: collections, color: '#16a34a' },
    { name: 'Common Fund Exp', amount: commonFundExpenses, color: '#2563eb' },
    { name: 'Personal Exp', amount: personalExpenses, color: '#7c3aed' },
    { name: 'Total Expenses', amount: totalExpenses, color: '#dc2626' },
  ];

  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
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
            contentStyle={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)',
              borderRadius: 10,
              fontSize: 12,
            }}
            formatter={(val) => [formatCurrency(Number(val ?? 0), currencySymbol), 'Amount']}
          />
          <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={52}>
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
            innerRadius={52}
            outerRadius={84}
            paddingAngle={2}
          >
            {data.map((entry) => (
              <Cell key={entry.categoryId} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)',
              borderRadius: 10,
              fontSize: 12,
            }}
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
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
            contentStyle={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--border)',
              borderRadius: 10,
              fontSize: 12,
            }}
            formatter={(val, name) => [
              formatCurrency(Number(val ?? 0), currencySymbol),
              String(name ?? ''),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="totalExpenses"
            name="Total Expenses"
            fill="#2563eb"
            radius={[6, 6, 0, 0]}
            maxBarSize={40}
          />
          <Bar
            dataKey="totalCollections"
            name="Total Collections"
            fill="#16a34a"
            radius={[6, 6, 0, 0]}
            maxBarSize={40}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
