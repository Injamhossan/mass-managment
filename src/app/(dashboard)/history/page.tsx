import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getAllPeriodsArchive,
  getHousePeriodsAndSelected,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { PeriodHistoryManager } from '@/features/monthly-periods/period-history-manager';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Previous Months',
};

async function HistoryContent({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await requireAuthHouseContext();
  const { period: requestedPeriodId } = await searchParams;
  const { periods, selectedPeriod } = await getHousePeriodsAndSelected(
    ctx.house.id,
    requestedPeriodId
  );
  const archive = await getAllPeriodsArchive(ctx.house, periods);
  const now = new Date();

  return (
    <PeriodHistoryManager
      ctx={ctx}
      selectedPeriodId={selectedPeriod.id}
      archive={archive}
      currentYear={now.getFullYear()}
      currentMonth={now.getMonth() + 1}
    />
  );
}

export default function HistoryPage({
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
      <HistoryContent searchParams={searchParams} />
    </Suspense>
  );
}
