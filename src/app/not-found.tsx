import Link from 'next/link';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6 text-center space-y-5">
      <BrandLogo size={52} className="shadow-xs" />
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
          Page not found
        </h1>
        <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
          The MessMate page you requested does not exist or has moved.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link href="/dashboard">Open Dashboard</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">Back to Home</Link>
        </Button>
      </div>
    </div>
  );
}
