'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Minus } from 'lucide-react';
import {
  formatBdtPrice,
  getAnnualSavingsPercent,
  getEffectiveMonthlyPrice,
  PLAN_COMPARISON_ROWS,
  SAAS_PLANS,
  type BillingInterval,
} from '@/lib/saas/plans';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MarketingNavbar } from './marketing-navbar';
import { MarketingFooter } from './marketing-footer';

export function PricingCardsSection({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const [interval, setInterval] = useState<BillingInterval>('monthly');

  return (
    <div className="space-y-10">
      {/* Apple-style Segmented Billing Switch */}
      <div className="flex flex-col items-center gap-2.5">
        <div
          role="radiogroup"
          aria-label="Billing interval"
          className="inline-grid grid-cols-2 rounded-full bg-secondary p-1 text-xs font-medium"
        >
          <button
            type="button"
            role="radio"
            aria-checked={interval === 'monthly'}
            onClick={() => setInterval('monthly')}
            className={cn(
              'rounded-full px-5 py-1.5 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97] cursor-pointer',
              interval === 'monthly'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Monthly
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={interval === 'yearly'}
            onClick={() => setInterval('yearly')}
            className={cn(
              'rounded-full px-5 py-1.5 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97] cursor-pointer',
              interval === 'yearly'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Yearly · Save 17%
          </button>
        </div>
        <p className="text-xs text-muted-foreground text-center">
          All prices in BDT (৳). Pay via bKash, Nagad, Rocket, or Bank Transfer.
        </p>
      </div>

      {/* 3 Calm, High-Craft Plan Surfaces */}
      <div className="grid gap-5 lg:grid-cols-3">
        {SAAS_PLANS.map((plan) => {
          const monthlyEquivalent = getEffectiveMonthlyPrice(plan, interval);
          const savings = getAnnualSavingsPercent(plan);
          const ctaHref = isAuthenticated ? '/dashboard' : `/register?plan=${plan.slug}`;

          return (
            <div
              key={plan.slug}
              className={cn(
                'flex flex-col justify-between rounded-3xl border p-6 sm:p-7 transition-shadow',
                plan.highlighted
                  ? 'border-foreground/20 bg-card shadow-md dark:border-white/15'
                  : 'border-border/60 bg-card shadow-xs'
              )}
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
                    {plan.name}
                  </h3>
                  {plan.highlighted && (
                    <span className="text-xs font-medium text-primary">
                      Recommended
                    </span>
                  )}
                </div>

                <p className="mt-2 min-h-[42px] text-sm text-muted-foreground leading-relaxed">
                  {plan.tagline}
                </p>

                <div className="mt-6 pb-6 border-b border-border/60">
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-[-0.03em] tabular-nums text-foreground">
                      {formatBdtPrice(monthlyEquivalent)}
                    </span>
                    <span className="text-sm text-muted-foreground">/mo</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                    {plan.monthlyPriceBdt === 0
                      ? 'Free forever. No card required.'
                      : interval === 'yearly'
                        ? `Billed ${formatBdtPrice(plan.yearlyPriceBdt)} annually (${savings}% off)`
                        : `Or ${formatBdtPrice(plan.yearlyPriceBdt)} billed yearly`}
                  </p>
                </div>

                <ul className="mt-6 space-y-3 text-sm">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="text-foreground/85 leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Button
                  asChild
                  variant={plan.highlighted ? 'default' : 'secondary'}
                  size="lg"
                  className="w-full"
                >
                  <Link href={ctaHref}>
                    {isAuthenticated ? 'Manage in Dashboard' : plan.ctaLabel}
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function renderCellValue(val: string | boolean) {
  if (typeof val === 'boolean') {
    return val ? (
      <Check className="mx-auto h-4 w-4 text-foreground" />
    ) : (
      <Minus className="mx-auto h-4 w-4 text-muted-foreground/40" />
    );
  }
  return <span className="text-xs font-medium text-foreground">{val}</span>;
}

export function PricingView({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MarketingNavbar isAuthenticated={isAuthenticated} />

      <main className="flex-1">
        {/* Clean Typographic Hero */}
        <section className="mx-auto max-w-4xl px-4 pt-16 pb-12 sm:px-6 sm:pt-24 text-center space-y-4">
          <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
            Choose the right plan for your mess.
          </h1>
          <p className="mx-auto max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            Every tier includes exact Decimal.js meal calculations, bKash/Nagad/Rocket
            tracking, and downloadable A–Z member PDF receipts.
          </p>
        </section>

        {/* Plan Cards */}
        <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
          <PricingCardsSection isAuthenticated={isAuthenticated} />
        </section>

        {/* Feature Comparison — Clean Hairline Sheet */}
        <section className="border-t border-border/60 bg-card py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
                Compare plans in detail.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                No hidden math fees. Switching plans never locks or removes your past
                monthly records.
              </p>
            </div>

            {/* Mobile Comparison */}
            <div className="divide-y divide-border/60 rounded-2xl border border-border/60 bg-background md:hidden">
              {PLAN_COMPARISON_ROWS.map((row) => (
                <div key={row.feature} className="p-4 space-y-2.5">
                  <p className="text-sm font-medium text-foreground">{row.feature}</p>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-card p-2">
                      <p className="text-[10px] text-muted-foreground mb-1">Free</p>
                      {renderCellValue(row.free)}
                    </div>
                    <div className="rounded-xl bg-card p-2">
                      <p className="text-[10px] font-semibold text-primary mb-1">Pro</p>
                      {renderCellValue(row.pro)}
                    </div>
                    <div className="rounded-xl bg-card p-2">
                      <p className="text-[10px] text-muted-foreground mb-1">Hostel</p>
                      {renderCellValue(row.hostel)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Comparison */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[46%] pl-0">Feature</TableHead>
                    <TableHead className="text-center">Starter Free</TableHead>
                    <TableHead className="text-center text-foreground">
                      Pro Mess
                    </TableHead>
                    <TableHead className="text-center pr-0">Hostel</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PLAN_COMPARISON_ROWS.map((row) => (
                    <TableRow key={row.feature}>
                      <TableCell className="pl-0 font-medium text-foreground">
                        {row.feature}
                      </TableCell>
                      <TableCell className="text-center">
                        {renderCellValue(row.free)}
                      </TableCell>
                      <TableCell className="text-center">
                        {renderCellValue(row.pro)}
                      </TableCell>
                      <TableCell className="text-center pr-0">
                        {renderCellValue(row.hostel)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Quiet Payment & FAQ Note */}
            <div className="flex flex-col gap-3 border-t border-border/60 pt-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  No international credit card needed.
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Pay seamlessly via bKash, Nagad, Rocket, or Bangladeshi Bank Transfer.
                </p>
              </div>
              <Link
                href="/faq"
                className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4 shrink-0"
              >
                Read billing &amp; plan FAQ
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
