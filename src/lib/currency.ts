import Decimal from 'decimal.js';

export function toDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

export function formatCurrency(
  amount: string | number | Decimal | null | undefined,
  symbol = 'RM',
  options?: { signed?: boolean; decimals?: number }
): string {
  const dec = toDecimal(amount);
  const decimals = options?.decimals ?? 2;
  const absFormatted = dec
    .abs()
    .toFixed(decimals)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  if (dec.isNegative()) {
    return `-${symbol} ${absFormatted}`;
  }
  if (options?.signed && dec.greaterThan(0)) {
    return `+${symbol} ${absFormatted}`;
  }
  return `${symbol} ${absFormatted}`;
}

export function formatMeals(value: string | number | Decimal): string {
  const dec = toDecimal(value);
  return dec.isInteger() ? dec.toFixed(0) : dec.toFixed(1);
}
