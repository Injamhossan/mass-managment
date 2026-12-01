import { Suspense } from 'react';
import type { Metadata } from 'next';
import {
  getHousePeriodsAndSelected,
  getPeriodFullDataset,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { AccountingWorkspace } from '@/features/accounting/accounting-workspace';
import { PageLoader } from '@/components/shared/page-loader';

export const metadata: Metadata = {
  title: 'Automatic Accounting',
};

async function AccountingContent({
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

  return <AccountingWorkspace ctx={ctx} dataset={dataset} />;
}

export default function AccountingPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoader />}
    >
      <AccountingContent searchParams={searchParams} />
    </Suspense>
  );
}
