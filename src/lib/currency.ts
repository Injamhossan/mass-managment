import Decimal from 'decimal.js';

export function toDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  try {
    const dec = new Decimal(value);
    return dec.isFinite() ? dec : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

export function formatCurrency(
  amount: string | number | Decimal | null | undefined,
  symbol = '৳',
  options?: { signed?: boolean; decimals?: number }
): string {
  const decimals = options?.decimals ?? 2;
  const rounded = toDecimal(amount).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
  const absFormatted = rounded
    .abs()
    .toFixed(decimals)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  if (rounded.isNegative() && !rounded.isZero()) {
    return `-${symbol} ${absFormatted}`;
  }
  if (options?.signed && rounded.greaterThan(0)) {
    return `+${symbol} ${absFormatted}`;
  }
  return `${symbol} ${absFormatted}`;
}

export function formatMeals(value: string | number | Decimal): string {
  const dec = toDecimal(value);
  return dec.isInteger() ? dec.toFixed(0) : dec.toFixed(1);
}
