import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getCurrentUser } from '@/lib/data/queries';
import { PageLoader } from '@/components/shared/page-loader';
import { OverviewView } from '@/features/marketing/overview-view';

export const metadata: Metadata = {
  title: 'Workspace Overview',
  description:
    'Explore how Hishably handles daily 0.5 meals, Common Fund vs Personal bazar receipts, bKash/Nagad/Rocket deposits, and A–Z PDF receipts for Bangladesh messes.',
};

async function OverviewContent() {
  await connection();
  const isAuthenticated = isSupabaseConfigured()
    ? Boolean(await getCurrentUser())
    : false;
  return <OverviewView isAuthenticated={isAuthenticated} />;
}

export default function OverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
