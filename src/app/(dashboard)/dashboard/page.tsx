import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { DashboardView } from '@/features/dashboard/dashboard-view';
import { PageLoader } from '@/components/shared/page-loader';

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
      fallback={<PageLoader />}
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
