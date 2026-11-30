import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PeriodLockBanner({
  periodLabel,
  isAdmin,
}: {
  periodLabel: string;
  isAdmin: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p>
        <strong>{periodLabel} is closed.</strong> Historical records are protected and
        read-only.{' '}
        {isAdmin
          ? 'To make corrections, reopen this month from Previous Months / History with an audit reason.'
          : 'Contact your House Admin if a historical correction is required.'}
      </p>
    </div>
  );
}
