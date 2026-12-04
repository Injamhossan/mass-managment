import type { ReactNode } from 'react';
import { AuthTopbar } from '@/features/auth/auth-topbar';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <AuthTopbar />
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
        {children}
        <p className="mt-8 text-center text-[11px] text-muted-foreground max-w-sm leading-relaxed">
          Hishably · Less Hassle. More Balance.
          <br />
          Protected by Supabase Auth &amp; PostgreSQL Row Level Security.
        </p>
      </main>
    </div>
  );
}
