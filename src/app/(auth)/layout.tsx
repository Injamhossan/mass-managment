import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/shared/brand-logo';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 sm:p-8">
      <div className="mb-6 flex flex-col items-center gap-2.5 text-center">
        <BrandLogo size={56} className="shadow-sm" />
        <div>
          <p className="text-lg font-bold tracking-tight">MessMate</p>
          <p className="text-xs text-muted-foreground">Smart Bachelor Meal Manager</p>
        </div>
      </div>
      {children}
    </div>
  );
}
