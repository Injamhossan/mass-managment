export type SaasPlanSlug = 'free' | 'pro' | 'hostel';
export type BillingInterval = 'monthly' | 'yearly';

export interface SaasPlanLimits {
  maxActiveMembers: number | null; // null = unlimited
  maxHistoryMonths: number | null; // null = unlimited
  receiptStorageMb: number;
  pdfMemberReceipts: boolean;
  coAdminDelegation: boolean;
  auditLogs: boolean;
  apiExports: boolean;
  prioritySupport: boolean;
  multiHouse: boolean;
}

export interface SaasPlanDefinition {
  slug: SaasPlanSlug;
  name: string;
  tagline: string;
  badge?: string;
  highlighted?: boolean;
  monthlyPriceBdt: number;
  yearlyPriceBdt: number;
  ctaLabel: string;
  limits: SaasPlanLimits;
  highlights: string[];
}

export const SAAS_PLANS: readonly SaasPlanDefinition[] = [
  {
    slug: 'free',
    name: 'Starter Free',
    tagline: 'Everything a small bachelor mess needs to ditch spreadsheets forever.',
    monthlyPriceBdt: 0,
    yearlyPriceBdt: 0,
    ctaLabel: 'Start Free',
    limits: {
      maxActiveMembers: 8,
      maxHistoryMonths: 6,
      receiptStorageMb: 250,
      pdfMemberReceipts: true,
      coAdminDelegation: true,
      auditLogs: true,
      apiExports: true,
      prioritySupport: false,
      multiHouse: false,
    },
    highlights: [
      'Up to 8 active house members',
      'Daily Breakfast, Lunch & Dinner meal sheets (0.5 steps)',
      'Bazar vs Shared Utility & Common Fund accounting',
      'bKash, Nagad, Rocket, Bank & Cash tracking',
      'Exact Decimal.js monthly settlements (0.00 drift)',
      'A–Z Individual Member PDF Receipts & CSV exports',
      '250 MB private receipt screenshot storage',
    ],
  },
  {
    slug: 'pro',
    name: 'Pro Mess',
    tagline: 'Built for growing messes that want full history, Co-Admins, and cloud receipts.',
    badge: 'Most Popular',
    highlighted: true,
    monthlyPriceBdt: 299,
    yearlyPriceBdt: 2990,
    ctaLabel: 'Choose Pro Mess',
    limits: {
      maxActiveMembers: 25,
      maxHistoryMonths: null,
      receiptStorageMb: 5120,
      pdfMemberReceipts: true,
      coAdminDelegation: true,
      auditLogs: true,
      apiExports: true,
      prioritySupport: true,
      multiHouse: false,
    },
    highlights: [
      'Up to 25 active house members',
      'Unlimited multi-month archive & trend analytics',
      '5 GB encrypted bazar & payment screenshot storage',
      'Co-Admin delegation & Last-Admin protection',
      'Immutable JSON Audit Logs & closed-month locks',
      'Automated API CSV/JSON exports & custom categories',
      'Priority support via in-app Support Desk',
    ],
  },
  {
    slug: 'hostel',
    name: 'Hostel & Multi-Mess',
    tagline: 'For student hostels, mess managers, and multi-flat properties across Bangladesh.',
    badge: 'Scale',
    monthlyPriceBdt: 799,
    yearlyPriceBdt: 7990,
    ctaLabel: 'Choose Hostel Plan',
    limits: {
      maxActiveMembers: null,
      maxHistoryMonths: null,
      receiptStorageMb: 25600,
      pdfMemberReceipts: true,
      coAdminDelegation: true,
      auditLogs: true,
      apiExports: true,
      prioritySupport: true,
      multiHouse: true,
    },
    highlights: [
      'Unlimited active members per mess',
      'Multi-mess management & priority onboarding',
      '25 GB private receipt archive storage',
      'Unlimited historical periods & PDF/CSV statements',
      'Webhook integrations & custom export workflows',
      'Dedicated priority support channel',
    ],
  },
] as const;

export interface PlanComparisonRow {
  feature: string;
  category: 'Core Mess' | 'Accounting & Exports' | 'Control & Security' | 'Support';
  free: string | boolean;
  pro: string | boolean;
  hostel: string | boolean;
}

export const PLAN_COMPARISON_ROWS: readonly PlanComparisonRow[] = [
  {
    feature: 'Active House Members',
    category: 'Core Mess',
    free: 'Up to 8',
    pro: 'Up to 25',
    hostel: 'Unlimited',
  },
  {
    feature: 'Daily Meal Tracking (0, 0.5, 1, 1.5, 2)',
    category: 'Core Mess',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'bKash, Nagad, Rocket, Bank & Cash Collections',
    category: 'Core Mess',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Private Receipt & Screenshot Storage',
    category: 'Core Mess',
    free: '250 MB',
    pro: '5 GB',
    hostel: '25 GB',
  },
  {
    feature: 'Decimal.js Double-Entry Accounting Engine',
    category: 'Accounting & Exports',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Individual A–Z Member PDF Receipts & CSV',
    category: 'Accounting & Exports',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Monthly Archive History',
    category: 'Accounting & Exports',
    free: '6 Months',
    pro: 'Unlimited',
    hostel: 'Unlimited',
  },
  {
    feature: 'Month-over-Month Comparison & Trends',
    category: 'Accounting & Exports',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Admin Approval Queue & Closed-Month Locks',
    category: 'Control & Security',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Co-Admin Power Delegation & Transfer',
    category: 'Control & Security',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'Immutable JSON Audit Logs & PostgreSQL RLS',
    category: 'Control & Security',
    free: true,
    pro: true,
    hostel: true,
  },
  {
    feature: 'In-App Support & Priority Response',
    category: 'Support',
    free: 'Standard',
    pro: 'Priority',
    hostel: 'Dedicated',
  },
];

export function getPlanBySlug(slug: string | null | undefined): SaasPlanDefinition {
  return SAAS_PLANS.find((p) => p.slug === slug) ?? SAAS_PLANS[0];
}

export function getEffectiveMonthlyPrice(
  plan: SaasPlanDefinition,
  interval: BillingInterval
): number {
  if (interval === 'monthly') return plan.monthlyPriceBdt;
  if (plan.yearlyPriceBdt === 0) return 0;
  return Math.round(plan.yearlyPriceBdt / 12);
}

export function getAnnualSavingsPercent(plan: SaasPlanDefinition): number {
  const fullYear = plan.monthlyPriceBdt * 12;
  if (fullYear <= 0 || plan.yearlyPriceBdt >= fullYear) return 0;
  return Math.round(((fullYear - plan.yearlyPriceBdt) / fullYear) * 100);
}

export function formatBdtPrice(amount: number): string {
  return `৳${amount.toLocaleString('en-US')}`;
}
