'use client';

import Link from 'next/link';
import { Moon, Sun } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/providers/theme-provider';

export function AuthTopbar() {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-border/50 material-bar">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 shrink-0 press"
          aria-label="Hishably Home"
        >
          <BrandLogo size={26} />
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
            Hishably
          </span>
        </Link>

        <div className="flex items-center gap-4">
          <nav
            aria-label="Explore Hishably"
            className="hidden sm:flex items-center gap-5 text-xs text-muted-foreground"
          >
            <Link
              href="/overview"
              className="transition-colors hover:text-foreground"
            >
              Overview
            </Link>
            <Link
              href="/pricing"
              className="transition-colors hover:text-foreground"
            >
              Pricing
            </Link>
            <Link
              href="/faq"
              className="transition-colors hover:text-foreground"
            >
              FAQ
            </Link>
          </nav>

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
        </div>
      </div>
    </header>
  );
}
