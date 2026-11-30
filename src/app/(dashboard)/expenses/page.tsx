import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { getTodayISO } from '@/lib/date';
import { ExpenseManager } from '@/features/expenses/expense-manager';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Bazar & Expenses',
};

async function ExpensesContent({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await requireAuthHouseContext();
  const { period: requestedPeriodId } = await searchParams;
  const { selectedPeriod } = await getHousePeriodsAndSelected(
    ctx.house.id,
    requestedPeriodId
  );
  const dataset = await getPeriodFullDataset(ctx.house, selectedPeriod);

  return (
    <ExpenseManager ctx={ctx} dataset={dataset} defaultDate={getTodayISO()} />
  );
}

export default function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <ExpensesContent searchParams={searchParams} />
    </Suspense>
  );
}
