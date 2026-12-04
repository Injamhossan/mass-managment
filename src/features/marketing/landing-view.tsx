import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MarketingNavbar } from './marketing-navbar';
import { MarketingFooter } from './marketing-footer';
import { PricingCardsSection } from './pricing-view';

const FAQS = [
  {
    q: 'How does Hishably handle 0.5 meals and zero-meal months?',
    a: 'Every breakfast, lunch, and dinner slot supports 0, 0.5, 1, 1.5, or 2 portions. If total monthly meals are zero, the meal rate displays "Not Available" instead of dividing by zero.',
  },
  {
    q: 'What if someone buys bazar using money from the Common House Fund?',
    a: 'Hishably separates who bought the groceries from how they were paid. Common-fund spending reduces house cash without inflating personal credit, while personal out-of-pocket bazar credits that roommate directly.',
  },
  {
    q: 'Can normal members invite outsiders or approve their own deposits?',
    a: 'No. House invite codes are hidden from normal members at the PostgreSQL column-privilege level, and only House Admins or Co-Admins can approve deposits, expenses, or close monthly periods.',
  },
  {
    q: 'Can every roommate download their complete monthly receipt?',
    a: 'Yes. Any member can download an A–Z monthly PDF receipt or CSV statement containing daily meals, house meal rate, shared bills, deposits, personal bazar, and their exact pay or receive balance.',
  },
];

export function LandingView({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-card text-foreground">
      <MarketingNavbar isAuthenticated={isAuthenticated} />

      <main className="flex-1">
        {/* 1. Centered Editorial Apple Hero */}
        <section className="mx-auto max-w-5xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20 text-center">
          <div className="mx-auto max-w-3xl space-y-5">
            <p className="text-xs sm:text-sm font-medium tracking-[-0.005em] text-muted-foreground">
              Hishably for Bangladesh · BDT (৳)
            </p>
            <h1 className="text-4xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.036em] leading-[1.04] text-foreground">
              Mess accounting.
              <br />
              Down to the exact paisa.
            </h1>
            <p className="mx-auto max-w-xl text-base sm:text-xl font-normal tracking-[-0.01em] text-muted-foreground leading-relaxed">
              Daily meals, bazar receipts, bKash and Nagad deposits, and automatic
              monthly settlements — unified in one calm workspace.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
              <Button asChild size="lg" className="px-7">
                <Link href={isAuthenticated ? '/dashboard' : '/register'}>
                  {isAuthenticated ? 'Open Dashboard' : 'Get started free'}
                </Link>
              </Button>
              <Link
                href={isAuthenticated ? '/pricing' : '/login'}
                className="inline-flex items-center gap-0.5 text-sm sm:text-base font-medium text-primary hover:underline underline-offset-4"
              >
                {isAuthenticated ? 'View plans' : 'Sign in'}
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Realistic Product Surface Showcase (Apple Wallet / Ledger Aesthetic) */}
          <div className="mx-auto mt-14 max-w-4xl rounded-[28px] border border-border/60 bg-background p-4 sm:p-6 text-left shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border/60">
              <div>
                <p className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                  Uttara Sector 7 Bachelor Mess
                </p>
                <p className="text-xs text-muted-foreground">
                  December 2026 · Open Period
                </p>
              </div>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                Ledger balanced · 0.00 discrepancy
              </p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-card p-4 shadow-xs">
                <p className="text-xs text-muted-foreground">Monthly Meal Rate</p>
                <p className="mt-1.5 text-2xl font-semibold tracking-[-0.025em] tabular-nums">
                  ৳ 68.50
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                  240.0 meals across 6 members
                </p>
              </div>
              <div className="rounded-2xl bg-card p-4 shadow-xs">
                <p className="text-xs text-muted-foreground">Common Fund Cash</p>
                <p className="mt-1.5 text-2xl font-semibold tracking-[-0.025em] tabular-nums text-emerald-700 dark:text-emerald-400">
                  ৳ 4,250.00
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  After approved bazar spending
                </p>
              </div>
              <div className="rounded-2xl bg-card p-4 shadow-xs">
                <p className="text-xs text-muted-foreground">Shared Utilities</p>
                <p className="mt-1.5 text-2xl font-semibold tracking-[-0.025em] tabular-nums">
                  ৳ 3,600.00
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Equal split · ৳ 600.00 each
                </p>
              </div>
            </div>

            {/* Clean Inset Grouped Settlement List */}
            <div className="mt-4 overflow-hidden rounded-2xl bg-card shadow-xs divide-y divide-border/50">
              {[
                {
                  name: 'Arif Rahman',
                  meta: '42.5 meals · bKash + Personal Bazar',
                  amount: '+৳ 840.00',
                  status: 'Will Receive',
                  tone: 'text-emerald-700 dark:text-emerald-400',
                },
                {
                  name: 'Tanvir Hasan',
                  meta: '48.0 meals · Nagad Deposit',
                  amount: '-৳ 512.50',
                  status: 'Need to Pay',
                  tone: 'text-red-600 dark:text-red-400',
                },
                {
                  name: 'Nabil Karim',
                  meta: '39.0 meals · Rocket Deposit',
                  amount: '৳ 0.00',
                  status: 'Settled',
                  tone: 'text-muted-foreground',
                },
              ].map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between gap-4 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {row.name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {row.meta}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-semibold tabular-nums ${row.tone}`}>
                      {row.amount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{row.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Soft Canvas Editorial Feature Showcases (Real UI Vignettes, No Icon-Box Grid) */}
        <section id="overview" className="bg-background py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-16">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-3">
                <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.08]">
                  Designed around how a real mess runs.
                </h2>
                <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
                  Every workflow is built for speed on a phone at the bazar and clarity at
                  the end of the month.
                </p>
              </div>
              <Link
                href="/overview"
                className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4 shrink-0"
              >
                Explore full overview
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Two-Up Showcase Row */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Vignette 1: Touch Meal Entry */}
              <div className="flex flex-col justify-between rounded-3xl bg-card p-7 sm:p-8 shadow-xs space-y-8">
                <div className="space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em]">
                    One-tap daily meals.
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Log Breakfast, Lunch, and Dinner in 0.5 increments. Duplicate slots
                    update cleanly in place — with weekly, monthly, and calendar views.
                  </p>
                </div>

                {/* Authentic Meal Control Preview */}
                <div className="rounded-2xl bg-background p-4 space-y-3">
                  {[
                    { label: 'Breakfast', active: '0.5' },
                    { label: 'Lunch', active: '1' },
                    { label: 'Dinner', active: '1.5' },
                  ].map((slot) => (
                    <div
                      key={slot.label}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-xs font-medium text-muted-foreground w-16">
                        {slot.label}
                      </span>
                      <div className="grid flex-1 grid-cols-5 gap-1 rounded-xl bg-secondary p-1 text-center text-xs tabular-nums">
                        {['0', '0.5', '1', '1.5', '2'].map((q) => (
                          <span
                            key={q}
                            className={
                              q === slot.active
                                ? 'rounded-lg bg-card py-1 font-semibold text-foreground shadow-xs'
                                : 'py-1 text-muted-foreground'
                            }
                          >
                            {q}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Vignette 2: Common Fund vs Personal Bazar */}
              <div className="flex flex-col justify-between rounded-3xl bg-card p-7 sm:p-8 shadow-xs space-y-8">
                <div className="space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em]">
                    Common fund, never double-counted.
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Separate who went to bazar from whose money paid for it. Attach
                    bazar slips and bKash, Nagad, or Rocket screenshots right from your
                    camera.
                  </p>
                </div>

                <div className="rounded-2xl bg-background divide-y divide-border/50 text-xs">
                  <div className="flex items-center justify-between px-4 py-3.5">
                    <div>
                      <p className="font-medium text-foreground">
                        Weekly Fish &amp; Vegetables
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Bought by Tanvir · Paid from Common Fund
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">৳ 2,400.00</p>
                      <p className="text-[10px] text-muted-foreground">
                        House cash only
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3.5">
                    <div>
                      <p className="font-medium text-foreground">
                        Cooking Oil &amp; Spices
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Bought by Arif · Paid Personally
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        +৳ 850.00
                      </p>
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        Credited to Arif
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Wide Feature Showcase: A-Z Individual PDF Receipt */}
            <div className="grid items-center gap-8 rounded-3xl bg-card p-7 sm:p-10 shadow-xs lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-tight">
                  An A–Z receipt every roommate can verify.
                </h3>
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  End-of-month settlement shouldn&apos;t require explaining a spreadsheet
                  row by row. One tap generates an individual PDF receipt or CSV
                  statement with every meal, shared bill, deposit, and final balance.
                </p>
                <div className="pt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs font-medium text-foreground/80">
                  <span>PDF &amp; CSV exports</span>
                  <span>Co-Admin delegation</span>
                  <span>Closed-month locks</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-border/60 bg-background p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground">Hishably</p>
                      <p className="text-[10px] text-muted-foreground">
                        MEMBER MONTHLY RECEIPT
                      </p>
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      RCPT-202612-ARIF
                    </p>
                  </div>

                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Meal Cost (42.5 × ৳ 68.50)
                      </span>
                      <span className="font-medium">৳ 2,911.25</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Shared Utilities (Equal Split)
                      </span>
                      <span className="font-medium">৳ 600.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Deposits + Personal Bazar
                      </span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        ৳ 4,351.25
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2.5 text-sm font-semibold">
                      <span>Final Balance (Will Receive)</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        +৳ 840.00
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Signature Obsidian Dark Band — Accounting & Security */}
        <section id="accounting" className="bg-[#1d1d1f] text-[#f5f5f7] py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-14">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-medium text-[#a1a1a6]">
                  Precision &amp; Privacy
                </p>
                <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-white">
                  Decimal math.
                  <br />
                  Row-level isolation.
                </h2>
                <p className="text-base sm:text-lg text-[#a1a1a6] leading-relaxed">
                  Built on 28-digit Decimal.js arithmetic with Hamilton cent
                  reconciliation and PostgreSQL Row Level Security across every table.
                </p>
              </div>
              <Link
                href="/accounting-engine"
                className="inline-flex items-center gap-0.5 text-sm font-medium text-[#2997ff] hover:underline underline-offset-4 shrink-0"
              >
                Try the live calculator
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-8 border-t border-white/10 pt-10 sm:grid-cols-3">
              <div className="space-y-2">
                <p className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] tabular-nums text-white">
                  0.00
                </p>
                <p className="text-sm font-medium text-white">
                  Double-entry discrepancy
                </p>
                <p className="text-xs text-[#a1a1a6] leading-relaxed">
                  Common fund cash plus receivables minus payables always reconciles to
                  the exact paisa.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
                  RLS
                </p>
                <p className="text-sm font-medium text-white">
                  Database-enforced roles
                </p>
                <p className="text-xs text-[#a1a1a6] leading-relaxed">
                  Invite codes are revoked at the column level for non-admins, and
                  every sensitive change writes to an immutable audit log.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
                  5 min
                </p>
                <p className="text-sm font-medium text-white">
                  Private signed receipt links
                </p>
                <p className="text-xs text-[#a1a1a6] leading-relaxed">
                  Bazar bills and bKash screenshots live in private house-scoped
                  storage — never exposed publicly.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Minimal Hairline 3-Step Strip */}
        <section className="bg-card py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-12">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em]">
              From notebook to settled in three steps.
            </h2>

            <div className="grid gap-10 md:grid-cols-3">
              {[
                {
                  step: '1',
                  title: 'Create your house',
                  body: 'Set up your mess in BDT (৳) with default categories ready. Share your private Admin invite code with roommates.',
                },
                {
                  step: '2',
                  title: 'Log meals and deposits',
                  body: 'Roommates update daily meals and attach bKash, Nagad, or bazar slips. Admins approve with one tap.',
                },
                {
                  step: '3',
                  title: 'Close and settle',
                  body: 'Snapshot the month, lock history against edits, and share individual A–Z PDF receipts with everyone.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="border-t border-border/70 pt-5 space-y-2"
                >
                  <p className="text-xs font-medium text-muted-foreground tabular-nums">
                    Step {item.step}
                  </p>
                  <h3 className="text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Pricing Section */}
        <section id="pricing" className="bg-background py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-12">
            <div className="text-center max-w-xl mx-auto space-y-3">
              <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em]">
                Simple pricing.
              </h2>
              <p className="text-base text-muted-foreground">
                Start free with full accounting accuracy. Upgrade when your house needs
                more rooms or history.
              </p>
            </div>

            <PricingCardsSection isAuthenticated={isAuthenticated} />

            <div className="text-center">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                Compare all features
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* 6. Hairline Disclosure FAQ (Apple Support Style) */}
        <section id="faq" className="bg-card py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-10">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em]">
                Questions, answered.
              </h2>
              <Link
                href="/faq"
                className="inline-flex items-center gap-0.5 text-sm font-medium text-primary hover:underline underline-offset-4 shrink-0"
              >
                All questions
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="divide-y divide-border/70 border-y border-border/70">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-medium text-foreground [&::-webkit-details-marker]:hidden">
                    <span>{item.q}</span>
                    <Plus className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-45" />
                  </summary>
                  <p className="mt-3 pr-8 text-sm text-muted-foreground leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Quiet, Confident Closing Statement */}
        <section className="bg-background py-20 sm:py-28">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center space-y-5">
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.08]">
              Start your next month cleanly.
            </h2>
            <p className="mx-auto max-w-md text-base text-muted-foreground">
              Free for small bachelor messes. Ready in two minutes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Button asChild size="lg" className="px-7">
                <Link href={isAuthenticated ? '/dashboard' : '/register'}>
                  {isAuthenticated ? 'Go to Dashboard' : 'Create your mess'}
                </Link>
              </Button>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-0.5 text-sm sm:text-base font-medium text-primary hover:underline underline-offset-4"
              >
                Explore pricing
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
