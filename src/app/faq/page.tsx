import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getCurrentUser } from '@/lib/data/queries';
import { PageLoader } from '@/components/shared/page-loader';
import { FaqView } from '@/features/marketing/faq-view';

export const metadata: Metadata = {
  title: 'Help & FAQ',
  description:
    'Answers to common questions about Hishably meal sheets, Decimal.js accounting, bKash/Nagad/Rocket deposits, security, and plans.',
};

async function FaqContent() {
  await connection();
  const isAuthenticated = isSupabaseConfigured()
    ? Boolean(await getCurrentUser())
    : false;
  return <FaqView isAuthenticated={isAuthenticated} />;
}

export default function FaqPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <FaqContent />
    </Suspense>
  );
}
