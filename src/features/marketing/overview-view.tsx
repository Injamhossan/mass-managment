'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  ChevronRight,
  Download,
  KeyRound,
  Lock,
  Receipt,
  ShieldCheck,
  Utensils,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MarketingNavbar } from './marketing-navbar';
import { MarketingFooter } from './marketing-footer';

type RolePerspective = 'admin' | 'member';

const CHAPTERS = [
  { id: 'meals', label: 'Daily Meals' },
  { id: 'bazar', label: 'Bazar & Receipts' },
  { id: 'payments', label: 'bKash & Deposits' },
  { id: 'history', label: 'Month Close & Exports' },
];

const WEEKLY_PREVIEW = [
  { name: 'Arif Rahman', days: ['2.5', '3', '2', '3', '2.5', '2', '3'], total: '18.0' },
  { name: 'Tanvir Hasan', days: ['3', '3', '3', '2.5', '3', '3', '2.5'], total: '20.0' },
  { name: 'Nabil Karim', days: ['2', '2.5', '2', '2', '2.5', '1.5', '2'], total: '14.5' },
];

const PAYMENT_RAILS = [
  {
    name: 'bKash',
    detail: 'Track TrxID & screenshot proof',
    sample: 'TrxID: BK92M4X81Q',
  },
  {
    name: 'Nagad',
    detail: 'Instant deposit submission',
    sample: 'TrxID: NG74P1K29R',
  },
  {
    name: 'Rocket',
    detail: 'Verified before common fund credit',
    sample: 'TrxID: RK38D9L50T',
  },
  {
    name: 'Bank & Cash',
    detail: 'Direct hand-cash or IBFT transfers',
    sample: 'Verified by House Admin',
  },
];

export function OverviewView({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const [role, setRole] = useState<RolePerspective>('admin');

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MarketingNavbar isAuthenticated={isAuthenticated} />

      {/* Sticky Sub-Navigation Chapter Rail (Apple Product Tour Style) */}
      <div className="sticky top-14 z-30 border-b border-border/50 bg-card/80 backdrop-blur-xl">
        <div className="mx-auto flex h-11 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 overflow-x-auto no-scrollbar">
          <span className="text-xs font-semibold tracking-[-0.01em] text-foreground shrink-0">
            Workspace Overview
          </span>
          <nav
            aria-label="Overview Chapters"
            className="flex items-center gap-5 text-xs text-muted-foreground shrink-0"
          >
            {CHAPTERS.map((ch) => (
              <a
                key={ch.id}
                href={`#${ch.id}`}
                className="transition-colors hover:text-foreground whitespace-nowrap"
              >
                {ch.label}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <main className="flex-1">
        {/* 1. Asymmetric 12-Column Split Hero with Interactive Role Perspective Switcher */}
        <section className="bg-card border-b border-border/60">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <p className="text-xs font-medium text-muted-foreground">
                Inside Hishably
              </p>
              <h1 className="text-4xl sm:text-5xl font-semibold tracking-[-0.032em] leading-[1.06] text-foreground">
                Built for every day of the month, not just settlement night.
              </h1>
              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
                Whether you manage a 6-member flat in Uttara or track your own meals
                in Dhanmondi, Hishably gives each role the exact controls they need —
                nothing extra in the way.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Button asChild size="lg" className="px-6">
                  <Link href={isAuthenticated ? '/dashboard' : '/register'}>
                    {isAuthenticated ? 'Open Workspace' : 'Start your house free'}
                  </Link>
                </Button>
                <Link
                  href="/accounting-engine"
                  className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                >
                  Inspect the math engine
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Interactive Role Switcher Preview Surface */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-border/60 bg-background p-5 sm:p-6 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Preview perspective
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Workspace role perspective"
                    className="inline-grid grid-cols-2 rounded-full bg-secondary p-1 text-xs font-medium"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={role === 'admin'}
                      onClick={() => setRole('admin')}
                      className={cn(
                        'rounded-full px-3.5 py-1 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97] cursor-pointer',
                        role === 'admin'
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      House Admin
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={role === 'member'}
                      onClick={() => setRole('member')}
                      className={cn(
                        'rounded-full px-3.5 py-1 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97] cursor-pointer',
                        role === 'member'
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Roommate
                    </button>
                  </div>
                </div>

                {role === 'admin' ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/14 text-amber-700 dark:text-amber-300">
                          <Receipt className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Approval Queue
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            1 bazar slip · 1 bKash deposit awaiting review
                          </p>
                        </div>
                      </div>
                      <Badge variant="warning">2 Pending</Badge>
                    </div>

                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <KeyRound className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Private Invite Code
                          </p>
                          <p className="text-xs font-mono text-muted-foreground">
                            MESS-8K2P9Q · Hidden from members
                          </p>
                        </div>
                      </div>
                      <Badge variant="info">Admin Only</Badge>
                    </div>

                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                          <Lock className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Close &amp; Snapshot Month
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            Lock history · Promote Co-Admin anytime
                          </p>
                        </div>
                      </div>
                      <Badge variant="positive">0.00 Diff</Badge>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Utensils className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Today&apos;s Meal Sheet
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            Breakfast 0.5 · Lunch 1 · Dinner 1.5
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">3.0</span>
                    </div>

                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                          <Wallet className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Submit Deposit with Receipt
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            bKash ৳ 4,000.00 · Screenshot attached
                          </p>
                        </div>
                      </div>
                      <Badge variant="positive">Approved</Badge>
                    </div>

                    <div className="rounded-2xl bg-card p-4 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                          <Download className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            Personal A–Z PDF Receipt
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            Full daily log + exact pay/receive balance
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-primary">PDF / CSV</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Chapter 1: Daily, Weekly & Calendar Meals (5/7 Split) */}
        <section id="meals" className="scroll-mt-28 py-20 sm:py-24">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <p className="text-xs font-medium text-primary">01 · Meal Sheet</p>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] leading-[1.1]">
                Daily entry, weekly grid, monthly calendar.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Tap 0, 0.5, 1, 1.5, or 2 for Breakfast, Lunch, and Dinner. Duplicate
                entries for the same member and date update automatically in place —
                never inflating totals by accident.
              </p>
              <ul className="space-y-2 pt-1 text-sm text-foreground/85">
                {[
                  'Full 0.5 half-meal and guest meal support',
                  'Self-entry for roommates; full house sheet for Admins',
                  'Automatic daily consumption chart in the dashboard',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-3xl border border-border/60 bg-card p-5 sm:p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-border/60">
                  <div>
                    <p className="text-sm font-semibold">Weekly Meal Overview</p>
                    <p className="text-xs text-muted-foreground">
                      Sat Dec 12 – Fri Dec 18
                    </p>
                  </div>
                  <Badge variant="secondary">52.5 Total Meals</Badge>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-muted-foreground border-b border-border/50">
                        <th className="py-2 text-left font-medium">Member</th>
                        {['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => (
                          <th key={d} className="py-2 text-center font-medium">
                            {d}
                          </th>
                        ))}
                        <th className="py-2 text-right font-medium">Sum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 tabular-nums">
                      {WEEKLY_PREVIEW.map((row) => (
                        <tr key={row.name}>
                          <td className="py-3 font-medium text-foreground whitespace-nowrap pr-3">
                            {row.name}
                          </td>
                          {row.days.map((val, idx) => (
                            <td
                              key={`${row.name}-${idx}`}
                              className="py-3 text-center text-muted-foreground"
                            >
                              <span
                                className={cn(
                                  'inline-block min-w-7 rounded-lg px-1.5 py-0.5',
                                  val.includes('.5') &&
                                    'bg-primary/10 text-primary font-medium'
                                )}
                              >
                                {val}
                              </span>
                            </td>
                          ))}
                          <td className="py-3 text-right font-semibold text-foreground pl-3">
                            {row.total}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Chapter 2: Bazar, Common Fund & Private Receipt Proofs (7/5 Reversed Split) */}
        <section
          id="bazar"
          className="scroll-mt-28 border-y border-border/60 bg-card py-20 sm:py-24"
        >
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="order-2 lg:order-1 lg:col-span-7">
              <div className="rounded-3xl border border-border/60 bg-background p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      Karwan Bazar Weekly Groceries
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Purchased by Tanvir Hasan · Dec 14, 2026
                    </p>
                  </div>
                  <p className="text-lg font-semibold tabular-nums">৳ 3,450.00</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-2xl bg-card p-3.5 shadow-xs space-y-1">
                    <p className="text-muted-foreground">Payment Source</p>
                    <p className="font-semibold text-foreground">Common House Fund</p>
                    <p className="text-[11px] text-muted-foreground">
                      Deducts house cash only — does not inflate Tanvir&apos;s credit.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-card p-3.5 shadow-xs space-y-1">
                    <p className="text-muted-foreground">Category Allocation</p>
                    <p className="font-semibold text-foreground">Meal-Eligible Bazar</p>
                    <p className="text-[11px] text-muted-foreground">
                      Included in monthly meal rate calculation once approved.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-500/[0.08] px-4 py-3 dark:bg-emerald-400/[0.11]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <Camera className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                        bazar-slip-dec14.jpg · 412 KB
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Private storage · 5-minute signed preview URL
                      </p>
                    </div>
                  </div>
                  <Badge variant="positive">Verified</Badge>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 space-y-4 lg:col-span-5">
              <p className="text-xs font-medium text-primary">02 · Bazar &amp; Proofs</p>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] leading-[1.1]">
                Snap the slip. Separate the cash source.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Upload hand-written bazar memos or screenshots straight from your phone.
                Hishably verifies file type and size server-side, stores files in a
                private house-scoped bucket, and separates Common Fund cash from personal
                pocket expenses automatically.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Chapter 3: Bangladesh Payment Rails (Full-Bleed Calm Strip) */}
        <section id="payments" className="scroll-mt-28 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-primary">
                03 · Collections in Bangladesh
              </p>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] leading-[1.1]">
                Every deposit channel roommates actually use.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Roommates submit deposits with Transaction IDs and screenshot proofs.
                Every submission stays <em>Pending Approval</em> until a House Admin
                confirms it — so unverified transfers never distort house cash.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PAYMENT_RAILS.map((rail) => (
                <div
                  key={rail.name}
                  className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs space-y-3"
                >
                  <p className="text-base font-semibold tracking-[-0.015em]">
                    {rail.name}
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {rail.detail}
                  </p>
                  <p className="pt-2 border-t border-border/50 font-mono text-[11px] text-muted-foreground">
                    {rail.sample}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Chapter 4: Month Close, Audit Trail & A-Z Exports */}
        <section
          id="history"
          className="scroll-mt-28 border-t border-border/60 bg-card py-20 sm:py-24"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-12">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-medium text-primary">
                  04 · Settlement &amp; Governance
                </p>
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.028em] leading-[1.1]">
                  Close each month with confidence.
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  Snapshot final settlements, prevent accidental backdated edits via
                  PostgreSQL triggers, and hand every member a crisp A–Z PDF receipt.
                </p>
              </div>
              <Button asChild variant="secondary">
                <Link href="/pricing">View plans &amp; limits</Link>
              </Button>
            </div>

            <div className="grid gap-8 md:grid-cols-3">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Closed-period database locks',
                  desc: 'Once closed, historical meals, expenses, and collections become read-only at the PostgreSQL trigger level. Reopening always logs an audit reason.',
                },
                {
                  icon: Download,
                  title: 'A–Z PDF & CSV statements',
                  desc: 'Export complete house financial statements or individual roommate receipts — with CSV formula-injection sanitization built in.',
                },
                {
                  icon: Lock,
                  title: 'Co-Admin & clean handovers',
                  desc: 'Share management with a trusted roommate or transfer House Admin power in one step when someone moves out.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="border-t border-border/70 pt-5 space-y-2.5"
                  >
                    <Icon className="h-4 w-4 text-primary" />
                    <h3 className="text-base font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Quiet Next-Page Bridge */}
        <section className="bg-background py-16 sm:py-20">
          <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Next up</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
                Test the live Decimal.js accounting engine.
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/accounting-engine">
                  Try Live Calculator
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href={isAuthenticated ? '/dashboard' : '/register'}>
                  {isAuthenticated ? 'Dashboard' : 'Create Account'}
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
