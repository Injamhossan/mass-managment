import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import {
  getHouseAuditLogs,
  getHousePeriodsAndSelected,
  requireAuthHouseContext,
} from '@/lib/data/queries';
import { SettingsView } from '@/features/settings/settings-view';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Settings & Audit Logs',
};

async function SettingsContent() {
  const ctx = await requireAuthHouseContext();
  const supabase = await createClient();

  const [{ selectedPeriod }, categoriesRes, auditLogs] = await Promise.all([
    getHousePeriodsAndSelected(ctx.house.id),
    supabase
      .from('expense_categories')
      .select('*')
      .eq('house_id', ctx.house.id)
      .order('sort_order', { ascending: true }),
    ctx.isAdmin ? getHouseAuditLogs(ctx.house.id, 150) : Promise.resolve([]),
  ]);

  return (
    <SettingsView
      ctx={ctx}
      selectedPeriod={selectedPeriod}
      categories={categoriesRes.data ?? []}
      auditLogs={auditLogs}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
