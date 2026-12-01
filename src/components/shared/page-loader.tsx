import { Spinner } from '@/components/ui/spinner';

/** Route-level loading state: centered Apple activity indicator. */
export function PageLoader({ label }: { label?: string }) {
  return (
    <div
      className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-muted-foreground animate-scrim"
      aria-busy="true"
    >
      <Spinner className="h-7 w-7" />
      {label && <p className="text-xs tracking-wide">{label}</p>}
    </div>
  );
}
