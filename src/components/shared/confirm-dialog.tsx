'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, ShieldCheck, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export type ConfirmDialogTone = 'destructive' | 'warning' | 'primary';

export interface ConfirmDialogDetail {
  label: string;
  value: string;
  highlight?: boolean;
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  details?: ConfirmDialogDetail[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  icon?: ReactNode;
  loading?: boolean;
  onConfirm: () => void;
}

const TONE_ICON_STYLES: Record<ConfirmDialogTone, string> = {
  destructive:
    'bg-red-500/12 text-red-600 ring-1 ring-red-500/20 dark:bg-red-500/15 dark:text-red-400',
  warning:
    'bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-400',
  primary:
    'bg-primary/12 text-primary ring-1 ring-primary/20',
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'destructive',
  icon,
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const resolvedIcon =
    icon ??
    (tone === 'destructive' ? (
      <Trash2 className="h-5 w-5" />
    ) : tone === 'warning' ? (
      <AlertTriangle className="h-5 w-5" />
    ) : (
      <ShieldCheck className="h-5 w-5" />
    ));

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (loading) return;
        onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <div
            className={cn(
              'mb-1 flex h-12 w-12 items-center justify-center rounded-2xl',
              TONE_ICON_STYLES[tone]
            )}
          >
            {resolvedIcon}
          </div>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        {details && details.length > 0 && (
          <div className="rounded-2xl border border-border/60 bg-secondary/60 px-3.5 py-1 divide-y divide-border/50 text-xs">
            {details.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span className="text-muted-foreground shrink-0">{row.label}</span>
                <span
                  className={cn(
                    'truncate text-right tabular-nums',
                    row.highlight
                      ? 'text-sm font-semibold text-foreground'
                      : 'font-medium text-foreground'
                  )}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}

        <AlertDialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="w-full"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === 'destructive' ? 'destructive' : 'default'}
            disabled={loading}
            onClick={onConfirm}
            className={cn(
              'w-full',
              tone === 'warning' &&
                'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-black dark:hover:bg-amber-400'
            )}
          >
            {loading && <Spinner className="h-4 w-4" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
