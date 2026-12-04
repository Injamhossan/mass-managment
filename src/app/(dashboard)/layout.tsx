import { Suspense, type ReactNode } from 'react';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import {
  getHousePeriodsAndSelected,
  getPendingApprovalCounts,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import {
  evaluateWorkspaceAccess,
  getHousePlatformControl,
  getPlatformAdminContext,
  getPlatformSettings,
  getUserAccountControl,
} from '@/lib/platform/guards';
import { PlatformBlockedScreen } from '@/components/shared/platform-blocked-screen';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { AppShell } from '@/components/layout/app-shell';
import { Skeleton } from '@/components/ui/skeleton';

async function AuthenticatedDashboardShell({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const ctx = await requireAuthHouseContext();

  const [
    { periods, selectedPeriod },
    platformSettings,
    platformAdmin,
    userControl,
    houseControl,
  ] = await Promise.all([
    getHousePeriodsAndSelected(ctx.house.id),
    getPlatformSettings(),
    getPlatformAdminContext(),
    getUserAccountControl(ctx.userId),
    getHousePlatformControl(ctx.house.id),
  ]);

  const access = evaluateWorkspaceAccess({
    settings: platformSettings,
    isPlatformAdmin: Boolean(platformAdmin),
    userControl,
    houseControl,
  });

  if (!access.allowed) {
    return (
      <PlatformBlockedScreen
        kind={access.kind}
        title={access.title}
        message={access.message}
        supportEmail={access.supportEmail}
      />
    );
  }

  const pending = ctx.isAdmin
    ? await getPendingApprovalCounts(selectedPeriod.id)
    : { total: 0 };

  return (
    <AppShell
      ctx={ctx}
      periods={periods}
      selectedPeriod={selectedPeriod}
      pendingCount={pending.total}
      isPlatformAdmin={Boolean(platformAdmin)}
      announcement={{
        enabled: platformSettings.announcementEnabled,
        text: platformSettings.announcementText,
        tone: platformSettings.announcementTone,
      }}
    >
      {children}
    </AppShell>
  );
}

function DashboardShellSkeleton() {
  return (
    <div className="min-h-screen flex bg-background">
      <div className="hidden lg:block w-64 border-r border-border p-4 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
      <div className="flex-1 p-6 space-y-6">
        <Skeleton className="h-12 w-full" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AuthenticatedDashboardShell>{children}</AuthenticatedDashboardShell>
    </Suspense>
  );
}
