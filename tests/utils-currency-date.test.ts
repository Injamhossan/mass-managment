import { formatCurrency, formatMeals, toDecimal } from '@/lib/currency';
import {
  clampDateToPeriod,
  formatDisplayDate,
  formatShortDate,
  getMonthBounds,
  getMonthLabel,
  getPeriodDays,
} from '@/lib/date';
import { getInitials, slugify } from '@/lib/utils';

describe('Currency & Decimal Formatting', () => {
  test('toDecimal handles null, empty, invalid strings, NaN, and Infinity safely', () => {
    expect(toDecimal(null).toFixed(2)).toBe('0.00');
    expect(toDecimal('').toFixed(2)).toBe('0.00');
    expect(toDecimal('invalid').toFixed(2)).toBe('0.00');
    expect(toDecimal(Number.NaN).toFixed(2)).toBe('0.00');
    expect(toDecimal(Number.POSITIVE_INFINITY).toFixed(2)).toBe('0.00');
  });

  test('formatCurrency formats signs, thousand separators, and avoids -0.00', () => {
    expect(formatCurrency(5000, '৳')).toBe('৳ 5,000.00');
    expect(formatCurrency(1250.5, '৳', { signed: true })).toBe('+৳ 1,250.50');
    expect(formatCurrency(-250.75, '৳', { signed: true })).toBe('-৳ 250.75');
    expect(formatCurrency(-0.001, '৳')).toBe('৳ 0.00');
    expect(formatCurrency(Number.NaN, '৳')).toBe('৳ 0.00');
  });

  test('formatMeals strips .0 for integers and keeps .5 for halves', () => {
    expect(formatMeals(3)).toBe('3');
    expect(formatMeals('3.0')).toBe('3');
    expect(formatMeals(2.5)).toBe('2.5');
    expect(formatMeals(Number.NaN)).toBe('0');
  });
});

describe('Date Helpers', () => {
  test('formatDisplayDate & formatShortDate handle ISO dates and empty values', () => {
    expect(formatDisplayDate('2026-12-01')).toBe('01 Dec 2026');
    expect(formatShortDate('2026-12-01')).toBe('01 Dec');
    expect(formatDisplayDate(null)).toBe('—');
  });

  test('getMonthBounds & getMonthLabel handle leap years and standard months', () => {
    expect(getMonthLabel(2026, 12)).toBe('December 2026');
    expect(getMonthBounds(2024, 2)).toEqual({
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });
    expect(getMonthBounds(2026, 2)).toEqual({
      startDate: '2026-02-01',
      endDate: '2026-02-28',
    });
  });

  test('getPeriodDays returns empty array instead of throwing when start_date > end_date', () => {
    expect(
      getPeriodDays({ start_date: '2026-12-31', end_date: '2026-12-01' })
    ).toEqual([]);
    expect(
      getPeriodDays({ start_date: '2026-12-01', end_date: '2026-12-03' })
    ).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  test('clampDateToPeriod clamps out-of-range dates and normalizes full ISO timestamps', () => {
    const period = { start_date: '2026-12-01', end_date: '2026-12-31' };
    expect(clampDateToPeriod('2026-11-15', period)).toBe('2026-12-01');
    expect(clampDateToPeriod('2027-01-05', period)).toBe('2026-12-31');
    expect(clampDateToPeriod('2026-12-15T14:30:00Z', period)).toBe('2026-12-15');
    expect(clampDateToPeriod('2026-12-31T23:59:59Z', period)).toBe('2026-12-31');
  });
});

describe('General Utils', () => {
  test('getInitials and slugify work cleanly on edge cases', () => {
    expect(getInitials('Injam Hossan Mamun')).toBe('IH');
    expect(getInitials('   ')).toBe('MM');
    expect(slugify('Fish & Meat (Bazar)')).toBe('fish_meat_bazar');
  });
});
