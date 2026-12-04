import { Suspense } from 'react';
import type { Metadata } from 'next';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { requirePlatformAdminContext } from '@/lib/platform/guards';
import { getSuperAdminDashboardData } from '@/lib/platform/queries';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { PageLoader } from '@/components/shared/page-loader';
import { SuperAdminConsole } from '@/features/super-admin/super-admin-console';

export const metadata: Metadata = {
  title: 'Owner Control Center',
  robots: {
    index: false,
    follow: false,
  },
};

async function SuperAdminContent() {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const admin = await requirePlatformAdminContext();
  const data = await getSuperAdminDashboardData(admin);
  return <SuperAdminConsole data={data} />;
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
