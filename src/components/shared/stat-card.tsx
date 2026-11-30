import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: ReactNode;
  tone?: 'default' | 'primary' | 'positive' | 'negative' | 'warning';
  className?: string;
}

const TONE_STYLES = {
  default: 'bg-secondary text-foreground',
  primary: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  positive: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  negative: 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
};

const VALUE_TONES = {
  default: 'text-foreground',
  primary: 'text-foreground',
  positive: 'text-emerald-700 dark:text-emerald-400',
  negative: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-700 dark:text-amber-400',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'default',
  className,
}: StatCardProps) {
  return (
    <Card className={cn('p-5 flex flex-col justify-between gap-3', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
            TONE_STYLES[tone]
          )}
        >
          {icon}
        </div>
      </div>
      <div className="space-y-1">
        <p className={cn('text-2xl font-bold tracking-tight tabular-nums', VALUE_TONES[tone])}>
          {value}
        </p>
        {subtitle && (
          <p className="text-xs text-muted-foreground leading-relaxed">{subtitle}</p>
        )}
      </div>
    </Card>
  );
}
