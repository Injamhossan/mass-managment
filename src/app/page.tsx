import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getAuthHouseContext, getCurrentUser } from '@/lib/data/queries';
import { getPlatformAdminContext, getPlatformSettings } from '@/lib/platform/guards';
import { PlatformAnnouncementBar } from '@/components/shared/platform-announcement-bar';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { PageLoader } from '@/components/shared/page-loader';
import { LandingView } from '@/features/marketing/landing-view';

async function HomeEntry() {
  await connection();
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const [user, settings] = await Promise.all([
    getCurrentUser(),
    getPlatformSettings(),
  ]);

  if (!user) {
    return (
      <>
        <PlatformAnnouncementBar
          enabled={settings.announcementEnabled}
          text={settings.announcementText}
          tone={settings.announcementTone}
        />
        <LandingView isAuthenticated={false} />
      </>
    );
  }

  const [ctx, platformAdmin] = await Promise.all([
    getAuthHouseContext(),
    getPlatformAdminContext(),
  ]);

  if (!ctx) {
    if (platformAdmin) {
      redirect('/super-admin');
    }
    redirect('/onboarding');
  }

  redirect('/dashboard');
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <PageLoader />
        </div>
      }
    >
      <HomeEntry />
    </Suspense>
  );
}
