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

const ICON_TONES = {
  default: 'text-muted-foreground/80',
  primary: 'text-primary',
  positive: 'text-emerald-600 dark:text-emerald-400',
  negative: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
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
    <Card
      className={cn(
        'p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2.5">
        <p className="text-[13px] font-medium tracking-[-0.005em] text-muted-foreground leading-snug">
          {title}
        </p>
        <span
          className={cn(
            'shrink-0 opacity-90 [&_svg]:h-4 [&_svg]:w-4',
            ICON_TONES[tone]
          )}
        >
          {icon}
        </span>
      </div>
      <div className="space-y-1 min-w-0">
        <p
          className={cn(
            'text-2xl sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight tabular-nums break-words',
            VALUE_TONES[tone]
          )}
        >
          {value}
        </p>
        {subtitle && (
          <p className="text-xs text-muted-foreground leading-relaxed">{subtitle}</p>
        )}
      </div>
    </Card>
  );
}
