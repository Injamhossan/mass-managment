import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { DashboardView } from '@/features/dashboard/dashboard-view';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Dashboard',
};

async function DashboardContent({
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

  return <DashboardView ctx={ctx} dataset={dataset} />;
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-12 w-72" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
