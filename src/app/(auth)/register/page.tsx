import { Suspense } from 'react';
import type { Metadata } from 'next';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { RegisterForm } from '@/features/auth/register-form';
import { Skeleton } from '@/components/ui/skeleton';
import { SAAS_PLANS } from '@/lib/saas/plans';
import { getSafeOAuthErrorMessage } from '@/lib/security/oauth';

export const metadata: Metadata = {
  title: 'Create Account',
};

async function RegisterContent({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }
  const params = await searchParams;
  const selectedPlanName = params.plan
    ? SAAS_PLANS.find((p) => p.slug === params.plan)?.name
    : undefined;
  const initialError = getSafeOAuthErrorMessage(params.error);

  return (
    <RegisterForm
      selectedPlanName={selectedPlanName}
      initialError={initialError}
    />
  );
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full max-w-[460px] rounded-3xl" />}>
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}
