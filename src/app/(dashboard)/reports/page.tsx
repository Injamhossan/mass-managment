import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { ReportsView } from '@/features/reports/reports-view';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Monthly Reports',
};

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await requireAuthHouseContext();
  const { period: requestedPeriodId } = await searchParams;
  const { selectedPeriod, previousPeriod } = await getHousePeriodsAndSelected(
    ctx.house.id,
    requestedPeriodId
  );

  const [dataset, previousDataset] = await Promise.all([
    getPeriodFullDataset(ctx.house, selectedPeriod),
    previousPeriod
      ? getPeriodFullDataset(ctx.house, previousPeriod)
      : Promise.resolve(null),
  ]);

  return (
    <ReportsView
      ctx={ctx}
      dataset={dataset}
      previousDataset={previousDataset}
    />
  );
}

export default function ReportsPage({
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
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
