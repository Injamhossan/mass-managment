import { Suspense } from 'react';
import type { Metadata } from 'next';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { LoginForm } from '@/features/auth/login-form';
import { Skeleton } from '@/components/ui/skeleton';
import { getSafeOAuthErrorMessage } from '@/lib/security/oauth';

export const metadata: Metadata = {
  title: 'Sign In',
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }
  const params = await searchParams;
  const initialError = getSafeOAuthErrorMessage(params.error);
  return <LoginForm nextPath={params.next} initialError={initialError} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full max-w-md rounded-xl" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
