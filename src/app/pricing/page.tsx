import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getCurrentUser } from '@/lib/data/queries';
import { PageLoader } from '@/components/shared/page-loader';
import { PricingView } from '@/features/marketing/pricing-view';

export const metadata: Metadata = {
  title: 'Pricing Plans',
  description:
    'Transparent BDT pricing plans for MessMate bachelor mess management — Free Starter, Pro Mess, and Hostel / Multi-Mess.',
};

async function PricingContent() {
  await connection();
  const isAuthenticated = isSupabaseConfigured()
    ? Boolean(await getCurrentUser())
    : false;
  return <PricingView isAuthenticated={isAuthenticated} />;
}

export default function PricingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <PricingContent />
    </Suspense>
  );
}
