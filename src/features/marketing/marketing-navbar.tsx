'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Menu, Moon, Sun, X } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTheme } from '@/providers/theme-provider';

const NAV_LINKS = [
  { href: '/overview', label: 'Overview' },
  { href: '/accounting-engine', label: 'Accounting' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ' },
];

export function MarketingNavbar({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-border/50 material-bar">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 shrink-0 press"
          aria-label="MessMate Home"
        >
          <BrandLogo size={26} />
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
            MessMate
          </span>
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1"
        >
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs tracking-[-0.005em] transition-[background-color,color,transform] duration-150 active:scale-[0.97]',
                  active
                    ? 'bg-secondary font-medium text-foreground'
                    : 'font-normal text-foreground/75 hover:bg-secondary/60 hover:text-foreground'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 sm:h-8 sm:w-8"
            onClick={toggleTheme}
            aria-label="Toggle light or dark mode"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </Button>

          {isAuthenticated ? (
            <Button
              asChild
              size="sm"
              className="hidden sm:inline-flex h-7 px-3 text-xs"
            >
              <Link href="/dashboard">
                Dashboard
                <ChevronRight className="h-3.5 w-3.5 -mr-1" />
              </Link>
            </Button>
          ) : (
            <div className="hidden sm:flex items-center gap-3">
              <Link
                href="/login"
                className="text-xs font-normal text-foreground/80 transition-colors hover:text-foreground"
              >
                Sign in
              </Link>
              <Button asChild size="sm" className="h-7 px-3.5 text-xs">
                <Link href="/register">Get started</Link>
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden h-9 w-9"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Mobile Menu Sheet */}
      {mobileOpen && (
        <div className="border-t border-border/50 bg-card/95 backdrop-blur-xl px-5 py-5 space-y-4 md:hidden animate-scrim">
          <nav className="flex flex-col divide-y divide-border/50">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center justify-between py-3 text-base tracking-[-0.01em] active:opacity-60',
                    active ? 'font-semibold text-primary' : 'font-medium text-foreground'
                  )}
                >
                  <span>{item.label}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              );
            })}
          </nav>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {isAuthenticated ? (
              <Button asChild className="col-span-2">
                <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                  Open Dashboard
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="secondary">
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/register" onClick={() => setMobileOpen(false)}>
                    Get started
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
