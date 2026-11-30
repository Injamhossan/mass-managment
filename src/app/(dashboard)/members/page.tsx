import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireAuthHouseContext } from '@/lib/data/queries';
import { MemberManager } from '@/features/members/member-manager';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'House Members',
};

async function MembersContent() {
  const ctx = await requireAuthHouseContext();
  const supabase = await createClient();
  const { data: members } = await supabase
    .from('house_members')
    .select('*')
    .eq('house_id', ctx.house.id)
    .order('role', { ascending: true })
    .order('display_name', { ascending: true });

  return <MemberManager ctx={ctx} members={members ?? []} />;
}

export default function MembersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      }
    >
      <MembersContent />
    </Suspense>
  );
}
