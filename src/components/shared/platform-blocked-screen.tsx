import { LogOut, ShieldAlert, Wrench } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/actions/auth.actions';

interface PlatformBlockedScreenProps {
  kind: 'maintenance' | 'user_suspended' | 'house_suspended';
  title: string;
  message: string;
  supportEmail: string;
}

export function PlatformBlockedScreen({
  kind,
  title,
  message,
  supportEmail,
}: PlatformBlockedScreenProps) {
  const isMaintenance = kind === 'maintenance';
  const Icon = isMaintenance ? Wrench : ShieldAlert;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 sm:p-8 text-foreground">
      <div className="w-full max-w-md rounded-3xl border border-border/60 bg-card p-7 sm:p-8 text-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10 space-y-5">
        <div className="mx-auto flex flex-col items-center gap-3">
          <BrandLogo size={42} />
          <div
            className={
              isMaintenance
                ? 'flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/14 text-amber-700 dark:text-amber-300'
                : 'flex h-12 w-12 items-center justify-center rounded-full bg-red-500/12 text-red-600 dark:text-red-400'
            }
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">{message}</p>
        </div>

        <div className="rounded-2xl bg-secondary/60 px-4 py-3 text-xs text-muted-foreground">
          Need help? Contact{' '}
          <span className="font-medium text-foreground">{supportEmail}</span>
        </div>

        <form action={logoutAction}>
          <Button type="submit" variant="secondary" className="w-full">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </form>
      </div>
    </div>
  );
}
