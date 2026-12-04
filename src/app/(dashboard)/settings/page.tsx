import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import {
  getHousePeriodsAndSelected,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { SettingsView } from '@/features/settings/settings-view';
import { PageLoader } from '@/components/shared/page-loader';

export const metadata: Metadata = {
  title: 'Settings',
};

async function SettingsContent() {
  const ctx = await requireAuthHouseContext();
  const supabase = await createClient();

  const [{ selectedPeriod }, categoriesRes] = await Promise.all([
    getHousePeriodsAndSelected(ctx.house.id),
    supabase
      .from('expense_categories')
      .select('*')
      .eq('house_id', ctx.house.id)
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <SettingsView
      ctx={ctx}
      selectedPeriod={selectedPeriod}
      categories={categoriesRes.data ?? []}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SettingsContent />
    </Suspense>
  );
}
