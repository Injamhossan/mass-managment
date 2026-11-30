import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getAuthHouseContext, getCurrentUser } from '@/lib/data/queries';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { Skeleton } from '@/components/ui/skeleton';

async function RootRedirector() {
  await connection();
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const ctx = await getAuthHouseContext();
  if (!ctx) {
    redirect('/onboarding');
  }

  redirect('/dashboard');
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8">
          <div className="w-full max-w-md space-y-4">
            <Skeleton className="h-10 w-48 mx-auto" />
            <Skeleton className="h-44 w-full" />
          </div>
        </div>
      }
    >
      <RootRedirector />
    </Suspense>
  );
}
