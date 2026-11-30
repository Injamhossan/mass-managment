'use client';

import { useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { selectActivePeriodCookieAction } from '@/actions/house.actions';

export function usePeriodSelection() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const selectPeriod = (periodId: string, navigateTo?: string) => {
    startTransition(async () => {
      await selectActivePeriodCookieAction(periodId);
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set('period', periodId);
      const targetPath = navigateTo ?? pathname;
      router.push(`${targetPath}?${nextParams.toString()}`);
      router.refresh();
    });
  };

  return { selectPeriod, isPending };
}
