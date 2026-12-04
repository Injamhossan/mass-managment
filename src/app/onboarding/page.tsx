import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getAuthHouseContext, getCurrentUser } from '@/lib/data/queries';
import { getPlatformAdminContext } from '@/lib/platform/guards';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { OnboardingView } from '@/features/auth/onboarding-view';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'House Setup',
};

async function OnboardingContent() {
  await connection();
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  const [existing, platformAdmin] = await Promise.all([
    getAuthHouseContext(),
    getPlatformAdminContext(),
  ]);
  if (existing) {
    redirect('/dashboard');
  }
  if (platformAdmin) {
    redirect('/super-admin');
  }

  return <OnboardingView userEmail={user.email ?? ''} />;
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8">
          <Skeleton className="h-96 w-full max-w-xl rounded-xl" />
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
