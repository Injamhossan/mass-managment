import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getCurrentUser } from '@/lib/data/queries';
import { PageLoader } from '@/components/shared/page-loader';
import { AccountingEngineView } from '@/features/marketing/accounting-engine-view';

export const metadata: Metadata = {
  title: 'Accounting Engine & Security',
  description:
    'Test Hishably’s live 28-digit Decimal.js accounting engine with Hamilton cent reconciliation and inspect PostgreSQL Row Level Security specifications.',
};

async function AccountingEngineContent() {
  await connection();
  const isAuthenticated = isSupabaseConfigured()
    ? Boolean(await getCurrentUser())
    : false;
  return <AccountingEngineView isAuthenticated={isAuthenticated} />;
}

export default function AccountingEnginePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <AccountingEngineContent />
    </Suspense>
  );
}
