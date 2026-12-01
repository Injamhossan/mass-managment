'use client';

import { Spinner } from '@/components/ui/spinner';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';
import { useTheme } from '@/providers/theme-provider';

/**
 * Single app-wide Toaster (mounted once in the root layout).
 * - Follows the app theme (Sonner's default is always "light").
 * - Neutral translucent "material" surface with a colored status icon
 *   (Apple-style) instead of loud full-color toasts.
 * - Styled through Sonner's CSS variables, so no `!important` hacks.
 */
export function AppToaster() {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      position="top-center"
      offset={{ top: 16, right: 16 }}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)', left: 12, right: 12 }}
      visibleToasts={3}
      duration={3500}
      gap={10}
      closeButton
      icons={{
        success: <CheckCircle2 className="h-5 w-5 text-positive" />,
        error: <XCircle className="h-5 w-5 text-negative" />,
        warning: <AlertTriangle className="h-5 w-5 text-warning" />,
        info: <Info className="h-5 w-5 text-primary" />,
        loading: <Spinner className="h-5 w-5  text-muted-foreground"/>,
      }}
      toastOptions={{
        classNames: {
          toast: 'material-bar',
          title: 'tracking-[-0.006em]',
        },
      }}
      style={
        {
          '--normal-bg': 'color-mix(in srgb, var(--popover) 80%, transparent)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'color-mix(in srgb, var(--border) 70%, transparent)',
          '--success-bg': 'color-mix(in srgb, var(--popover) 80%, transparent)',
          '--success-text': 'var(--popover-foreground)',
          '--success-border': 'color-mix(in srgb, var(--border) 70%, transparent)',
          '--error-bg': 'color-mix(in srgb, var(--popover) 80%, transparent)',
          '--error-text': 'var(--popover-foreground)',
          '--error-border': 'color-mix(in srgb, var(--negative) 35%, transparent)',
          '--warning-bg': 'color-mix(in srgb, var(--popover) 80%, transparent)',
          '--warning-text': 'var(--popover-foreground)',
          '--warning-border': 'color-mix(in srgb, var(--warning) 35%, transparent)',
          '--info-bg': 'color-mix(in srgb, var(--popover) 80%, transparent)',
          '--info-text': 'var(--popover-foreground)',
          '--info-border': 'color-mix(in srgb, var(--border) 70%, transparent)',
          '--border-radius': '1.125rem',
          '--width': '380px',
        } as CSSProperties
      }
    />
  );
}
