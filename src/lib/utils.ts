import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { MealQuantity, MealType, PaymentMethod, SharedExpensePolicy } from '@/types/database.types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'MM';
  return cleaned
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export const MEAL_TYPES: ReadonlyArray<{
  value: MealType;
  label: string;
  short: string;
}> = [
  { value: 'breakfast', label: 'Breakfast', short: 'B' },
  { value: 'lunch', label: 'Lunch', short: 'L' },
  { value: 'dinner', label: 'Dinner', short: 'D' },
];

export const MEAL_QUANTITIES: readonly MealQuantity[] = [0, 0.5, 1, 1.5, 2];

export const PAYMENT_METHODS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
}> = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank Transfer' },
  { value: 'touch_n_go', label: "Touch 'n Go" },
  { value: 'other', label: 'Other' },
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank: 'Bank Transfer',
  touch_n_go: "Touch 'n Go",
  other: 'Other',
};

export const CURRENCIES: ReadonlyArray<{
  code: string;
  symbol: string;
  name: string;
}> = [
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka (BDT ৳)' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit (RM)' },
  { code: 'USD', symbol: '$', name: 'US Dollar ($)' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar (S$)' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee (₹)' },
  { code: 'GBP', symbol: '£', name: 'British Pound (£)' },
  { code: 'EUR', symbol: '€', name: 'Euro (€)' },
];

export const SHARED_EXPENSE_POLICIES: ReadonlyArray<{
  value: SharedExpensePolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'equal_active',
    label: 'Equal Split Among Active Members',
    description:
      'Shared utilities and non-meal expenses (water, electricity, internet, cleaning) are split equally among all active house members.',
  },
  {
    value: 'proportional_meals',
    label: 'Proportional to Monthly Meals',
    description:
      'Shared non-meal expenses are allocated according to each member’s meal share (falls back to equal split when total meals are zero).',
  },
];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
