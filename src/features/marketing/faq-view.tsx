'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { MarketingNavbar } from './marketing-navbar';
import { MarketingFooter } from './marketing-footer';

type FaqCategory =
  | 'all'
  | 'meals'
  | 'accounting'
  | 'payments'
  | 'security'
  | 'exports';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  question: string;
  answer: string;
}

const CATEGORIES: Array<{ id: FaqCategory; label: string }> = [
  { id: 'all', label: 'All Topics' },
  { id: 'meals', label: 'Meals & Bazar' },
  { id: 'accounting', label: 'Accounting Math' },
  { id: 'payments', label: 'bKash & Deposits' },
  { id: 'security', label: 'Security & Roles' },
  { id: 'exports', label: 'Exports & Plans' },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'half-meals',
    category: 'meals',
    question: 'How does Hishably handle 0.5 half-meals and guest meals?',
    answer:
      'Every Breakfast, Lunch, and Dinner slot supports 0, 0.5, 1, 1.5, or 2 portions. If someone eats a half-plate breakfast or brings a guest for dinner, you log it in one tap and all daily, weekly, and monthly totals update immediately.',
  },
  {
    id: 'duplicate-meals',
    category: 'meals',
    question: 'What happens if a meal entry is submitted twice for the same day?',
    answer:
      'Hishably enforces one slot per member, date, and meal type in PostgreSQL. Submitting again updates the existing slot cleanly in place instead of creating duplicate entries.',
  },
  {
    id: 'zero-meal-month',
    category: 'accounting',
    question: 'What if a new month has bazar expenses before anyone logs meals?',
    answer:
      'Instead of dividing by zero or breaking the page, the Meal Rate displays "Not Available" and clearly flags unallocated meal expenses until at least 0.5 meal is recorded.',
  },
  {
    id: 'common-fund-vs-personal',
    category: 'accounting',
    question: 'How does Common Fund spending differ from Personal out-of-pocket bazar?',
    answer:
      'Hishably separates who went to the bazar from whose money paid for it. Spending from the Common House Fund reduces remaining house cash without giving that buyer extra personal credit. Paying personally credits the paying roommate directly toward their monthly settlement.',
  },
  {
    id: 'paisa-rounding',
    category: 'accounting',
    question: 'Why does Hishably never have a 1–2 taka mismatch at month end?',
    answer:
      'Hishably uses 28-digit Decimal.js arithmetic and Largest-Remainder (Hamilton) cent apportionment rather than JavaScript floating-point numbers. Remaining Common Fund Cash + Total Receivables − Total Payables always reconciles to ৳ 0.00.',
  },
  {
    id: 'shared-utilities',
    category: 'accounting',
    question: 'How are Wi-Fi, gas, electricity, and cook bills split?',
    answer:
      'Non-meal shared utilities are tracked separately from the meal rate. Your House Admin can configure whether shared expenses split equally across active members or proportionally by meals.',
  },
  {
    id: 'bd-payment-methods',
    category: 'payments',
    question: 'Which Bangladeshi payment methods are supported for deposits?',
    answer:
      'Hishably supports Cash, bKash, Nagad, Rocket, Bank Transfer, and Other — along with Transaction ID (TrxID) fields and receipt screenshot uploads.',
  },
  {
    id: 'pending-approval',
    category: 'payments',
    question: 'Do unapproved bKash deposits or bazar entries change balances right away?',
    answer:
      'No. Member-submitted expenses and collections enter a Pending Approval queue. Balances, meal rates, and common fund cash only update after a House Admin or Co-Admin verifies and approves the record.',
  },
  {
    id: 'receipt-privacy',
    category: 'payments',
    question: 'Are uploaded bazar slips and bKash screenshots publicly accessible?',
    answer:
      'Never. Uploaded JPG, PNG, WebP, and PDF receipts are validated server-side and stored inside a private house-scoped Supabase Storage bucket. Previews use 5-minute signed URLs issued only to verified members of that house.',
  },
  {
    id: 'invite-code-security',
    category: 'security',
    question: 'Can normal roommates view or share the House Invite Code?',
    answer:
      'No. House invite codes are hidden from normal members at the PostgreSQL column-privilege level. Only House Admins and Co-Admins can view or regenerate the invite code.',
  },
  {
    id: 'co-admin-transfer',
    category: 'security',
    question: 'Can we appoint a Co-Admin or transfer House Admin when someone leaves?',
    answer:
      'Yes. From the Members page, a House Admin can grant Co-Admin privileges to help approve daily bazar and deposits, or cleanly transfer full House Admin ownership and step down to a normal member.',
  },
  {
    id: 'close-reopen-month',
    category: 'security',
    question: 'Can closed months be edited accidentally later?',
    answer:
      'Closing a monthly period snapshots final settlements and activates PostgreSQL triggers that block edits to meals, expenses, and collections in that month. If a real correction is needed, an Admin can reopen the month with a mandatory logged audit reason.',
  },
  {
    id: 'member-receipts',
    category: 'exports',
    question: 'Can each roommate download their own A–Z monthly receipt?',
    answer:
      'Yes. Both House Admins and individual roommates can export clean A–Z PDF receipts and formula-safe CSV statements containing daily meals, exact meal rate, shared bills, approved deposits, personal bazar, and final pay or receive amounts.',
  },
  {
    id: 'free-plan-data',
    category: 'exports',
    question: 'Does Starter Free include the full accounting engine, and is my history safe?',
    answer:
      'Yes. Every plan — including Starter Free (৳ 0 forever for up to 8 active members) — uses the exact same Decimal.js accounting engine, bKash/Nagad/Rocket tracking, and A–Z PDF receipts. Upgrading or switching plans never deletes or alters past records.',
  },
];

export function FaqView({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FaqCategory>('all');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MarketingNavbar isAuthenticated={isAuthenticated} />

      <main className="flex-1">
        {/* 1. Apple Support Search Hero (Completely distinct layout) */}
        <section className="border-b border-border/60 bg-card py-16 sm:py-22">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center space-y-6">
            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl font-semibold tracking-[-0.032em] leading-[1.06]">
                How can we help?
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground">
                Instant answers on meals, Decimal.js settlements, bKash receipts,
                admin controls, and pricing.
              </p>
            </div>

            {/* Instant Search Bar (Zero Debounce Lag) */}
            <div className="relative mx-auto max-w-xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search meals, bKash, common fund, PDF receipt..."
                aria-label="Search frequently asked questions"
                className="h-12 w-full rounded-2xl border border-input bg-background pl-11 pr-10 text-sm text-foreground shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/20"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Tactile Topic Filter Pills */}
            <div
              role="tablist"
              aria-label="FAQ Topics"
              className="flex flex-wrap items-center justify-center gap-2 pt-1"
            >
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat.id)}
                    className={cn(
                      'rounded-full px-3.5 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer',
                      active
                        ? 'bg-foreground text-background'
                        : 'bg-secondary text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Hairline Disclosure Knowledge Base */}
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-6">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing{' '}
                <strong className="font-medium text-foreground tabular-nums">
                  {filteredItems.length}
                </strong>{' '}
                {filteredItems.length === 1 ? 'answer' : 'answers'}
              </span>
              {(query || category !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                  className="font-medium text-primary hover:underline underline-offset-4 cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>

            {filteredItems.length === 0 ? (
              <div className="rounded-3xl border border-border/60 bg-card p-10 text-center space-y-3">
                <p className="text-base font-semibold">No matching questions found</p>
                <p className="text-sm text-muted-foreground">
                  Try searching with a broader term like &ldquo;bKash&rdquo;,
                  &ldquo;meal&rdquo;, or &ldquo;PDF&rdquo;.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                >
                  Show all questions
                </Button>
              </div>
            ) : (
              <div className="rounded-3xl border border-border/60 bg-card px-5 sm:px-7 divide-y divide-border/60 shadow-xs">
                {filteredItems.map((item) => (
                  <details key={item.id} className="group py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-[15px] sm:text-base font-medium text-foreground [&::-webkit-details-marker]:hidden">
                      <span>{item.question}</span>
                      <Plus className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-45" />
                    </summary>
                    <p className="mt-3 pr-8 text-sm text-muted-foreground leading-relaxed">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 3. Quiet 2-Column Resource Strip */}
        <section className="border-t border-border/60 bg-card py-14 sm:py-16">
          <div className="mx-auto grid max-w-3xl gap-8 px-4 sm:grid-cols-2 sm:px-6">
            <div className="space-y-2">
              <h2 className="text-base font-semibold">Want to see the math live?</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Test indivisible bazar splits, zero-meal safety, and Common Fund vs
                Personal pocket accounting directly in your browser.
              </p>
              <Link
                href="/accounting-engine"
                className="inline-flex items-center gap-0.5 pt-1 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                Open live calculator
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-semibold">Ready to set up your mess?</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Create a free house in BDT (৳) in under two minutes or join your
                roommates using their Admin invite code.
              </p>
              <Link
                href={isAuthenticated ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-0.5 pt-1 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Get started free'}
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
