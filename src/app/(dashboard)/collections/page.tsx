import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { getTodayISO } from '@/lib/date';
import { CollectionManager } from '@/features/collections/collection-manager';
import { PageLoader } from '@/components/shared/page-loader';

export const metadata: Metadata = {
  title: 'Money Collections',
};

async function CollectionsContent({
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
    <CollectionManager ctx={ctx} dataset={dataset} defaultDate={getTodayISO()} />
  );
}

export default function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader />}
    >
      <CollectionsContent searchParams={searchParams} />
    </Suspense>
  );
}
