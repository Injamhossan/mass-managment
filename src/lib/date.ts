import {
  eachDayOfInterval,
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfMonth,
} from 'date-fns';
import type { MonthlyPeriodRow } from '@/types/member.types';

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr.slice(0, 10));
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd MMM yyyy');
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr.slice(0, 10));
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd MMM');
}

export function formatDisplayDateTime(ts: string | null | undefined): string {
  if (!ts) return '—';
  const parsed = parseISO(ts);
  if (!isValid(parsed)) return ts;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function getTodayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function getMonthLabel(year: number, month: number): string {
  return format(new Date(year, month - 1, 1), 'MMMM yyyy');
}

export function getMonthBounds(year: number, month: number): {
  startDate: string;
  endDate: string;
} {
  const base = new Date(year, month - 1, 1);
  return {
    startDate: format(startOfMonth(base), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(base), 'yyyy-MM-dd'),
  };
}

export function getPeriodDays(period: Pick<MonthlyPeriodRow, 'start_date' | 'end_date'>): string[] {
  const start = parseISO(period.start_date);
  const end = parseISO(period.end_date);
  if (!isValid(start) || !isValid(end)) return [];
  return eachDayOfInterval({ start, end }).map((d) => format(d, 'yyyy-MM-dd'));
}

export function clampDateToPeriod(
  dateStr: string | null | undefined,
  period: Pick<MonthlyPeriodRow, 'start_date' | 'end_date'> | null | undefined
): string {
  const candidate = dateStr || getTodayISO();
  if (!period) return candidate;
  if (candidate < period.start_date) return period.start_date;
  if (candidate > period.end_date) return period.end_date;
  return candidate;
}
