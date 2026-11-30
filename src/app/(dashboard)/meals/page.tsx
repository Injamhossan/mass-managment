import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { getTodayISO } from '@/lib/date';
import { MealManager } from '@/features/meals/meal-manager';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Meal Management',
};

async function MealsContent({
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
    <MealManager ctx={ctx} dataset={dataset} defaultDate={getTodayISO()} />
  );
}

export default function MealsPage({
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
      <MealsContent searchParams={searchParams} />
    </Suspense>
  );
}
