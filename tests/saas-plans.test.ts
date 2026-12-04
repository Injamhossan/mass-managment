import {
  formatBdtPrice,
  getAnnualSavingsPercent,
  getEffectiveMonthlyPrice,
  getPlanBySlug,
  PLAN_COMPARISON_ROWS,
  SAAS_PLANS,
} from '@/lib/saas/plans';

describe('SaaS Plan Catalog (Phase 1)', () => {
  test('defines Free, Pro, and Hostel tiers with ascending limits and prices', () => {
    expect(SAAS_PLANS.map((p) => p.slug)).toEqual(['free', 'pro', 'hostel']);
    const [free, pro, hostel] = SAAS_PLANS;

    expect(free.monthlyPriceBdt).toBe(0);
    expect(pro.monthlyPriceBdt).toBeGreaterThan(free.monthlyPriceBdt);
    expect(hostel.monthlyPriceBdt).toBeGreaterThan(pro.monthlyPriceBdt);
    expect(free.limits.maxActiveMembers).toBe(8);
    expect(pro.limits.maxActiveMembers).toBe(25);
    expect(hostel.limits.maxActiveMembers).toBeNull();
  });

  test('getPlanBySlug falls back safely to Starter Free for unknown or null slugs', () => {
    expect(getPlanBySlug('pro').slug).toBe('pro');
    expect(getPlanBySlug('hostel').slug).toBe('hostel');
    expect(getPlanBySlug('unknown-tier').slug).toBe('free');
    expect(getPlanBySlug(null).slug).toBe('free');
  });

  test('computes yearly discount percentage, monthly equivalents, and BDT formatting', () => {
    const pro = getPlanBySlug('pro');
    expect(getEffectiveMonthlyPrice(pro, 'monthly')).toBe(299);
    expect(getEffectiveMonthlyPrice(pro, 'yearly')).toBe(249);
    expect(getAnnualSavingsPercent(pro)).toBe(17);

    const free = getPlanBySlug('free');
    expect(getAnnualSavingsPercent(free)).toBe(0);
    expect(getEffectiveMonthlyPrice(free, 'yearly')).toBe(0);

    expect(formatBdtPrice(2990)).toBe('৳2,990');
    expect(formatBdtPrice(0)).toBe('৳0');
  });

  test('comparison matrix preserves core accounting and security across all tiers', () => {
    const accountingRow = PLAN_COMPARISON_ROWS.find((r) =>
      r.feature.includes('Decimal.js')
    );
    expect(accountingRow).toBeDefined();
    expect(accountingRow?.free).toBe(true);
    expect(accountingRow?.pro).toBe(true);
    expect(accountingRow?.hostel).toBe(true);
  });
});
