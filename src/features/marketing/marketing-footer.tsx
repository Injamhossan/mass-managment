import Link from 'next/link';
import { BrandLogo } from '@/components/shared/brand-logo';

export function MarketingFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <BrandLogo size={24} />
              <span className="text-sm font-semibold tracking-[-0.015em]">
                Hishably
              </span>
            </div>
            <p className="text-xs font-medium text-foreground/85 tracking-[-0.005em]">
              Less Hassle. More Balance.
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Bachelor mess meal and ledger software built for Bangladesh —
              BDT (৳), bKash, Nagad, Rocket, and cent-exact settlements.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Product</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>
                <Link href="/overview" className="hover:text-foreground transition-colors">
                  Overview
                </Link>
              </li>
              <li>
                <Link
                  href="/accounting-engine"
                  className="hover:text-foreground transition-colors"
                >
                  Accounting Engine
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-foreground transition-colors">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-foreground transition-colors">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Capabilities</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>Daily meal sheets (0.5 steps)</li>
              <li>Common fund vs personal bazar</li>
              <li>bKash, Nagad &amp; Rocket receipts</li>
              <li>A–Z member PDF &amp; CSV exports</li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Account</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>
                <Link href="/register" className="hover:text-foreground transition-colors">
                  Create a house
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-foreground transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/onboarding" className="hover:text-foreground transition-colors">
                  Join with invite code
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-border/60 pt-5 text-[11px] text-muted-foreground sm:flex-row sm:items-center">
          <p>
            Copyright © {new Date().getFullYear()} Hishably by Injamhossan. MIT License.
          </p>
          <p>Less Hassle. More Balance. • Bangladesh (BDT ৳)</p>
        </div>
      </div>
    </footer>
  );
}
