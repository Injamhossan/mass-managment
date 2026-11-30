import type { ReactNode } from 'react';
import { UtensilsCrossed } from 'lucide-react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 sm:p-8">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <UtensilsCrossed className="h-6 w-6" />
        </div>
        <div>
          <p className="text-lg font-bold tracking-tight">MessMate</p>
          <p className="text-xs text-muted-foreground">Smart Bachelor Meal Manager</p>
        </div>
      </div>
      {children}
    </div>
  );
}
