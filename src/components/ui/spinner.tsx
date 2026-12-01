import { cn } from '@/lib/utils';

/**
 * iOS-style activity indicator: 12 radial ticks that fade in sequence.
 * Pure CSS, inherits `currentColor` and size from className (default 1rem).
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('apple-spinner inline-block h-4 w-4 shrink-0 align-middle', className)}
    >
      {Array.from({ length: 12 }).map((_, i) => (
        <i key={i} style={{ ['--i' as string]: i }} />
      ))}
    </span>
  );
}
