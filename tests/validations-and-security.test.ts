import { loginSchema, registerSchema } from '@/lib/validations/auth.schema';
import { expenseFormSchema } from '@/lib/validations/expense.schema';
import { collectionFormSchema } from '@/lib/validations/collection.schema';
import { mealQuantitySchema, upsertMealEntrySchema } from '@/lib/validations/meal.schema';
import { reopenPeriodSchema } from '@/lib/validations/period.schema';
import { createCategorySchema, createHouseSchema } from '@/lib/validations/house.schema';
import { getSafeRedirectPath } from '@/lib/security/redirect';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('Zod Validation Schemas', () => {
  test('auth schemas enforce valid emails, password lengths, and matching confirmation', () => {
    expect(loginSchema.safeParse({ email: 'admin@mass.com', password: 'secret' }).success).toBe(
      true
    );
    expect(loginSchema.safeParse({ email: 'bad-email', password: 'secret' }).success).toBe(false);

    const mismatch = registerSchema.safeParse({
      fullName: 'Arif',
      email: 'arif@example.com',
      password: 'password123',
      confirmPassword: 'password456',
    });
    expect(mismatch.success).toBe(false);
  });

  test('expenseFormSchema requires paidByMemberId for personal source and rejects invalid calendar dates', () => {
    const missingPayer = expenseFormSchema.safeParse({
      periodId: UUID_1,
      title: 'Chicken',
      amount: 450,
      categoryId: UUID_2,
      purchaseDate: '2026-12-01',
      purchasedByMemberId: UUID_3,
      paymentSource: 'personal',
      paidByMemberId: null,
    });
    expect(missingPayer.success).toBe(false);

    const invalidCalendarDate = expenseFormSchema.safeParse({
      periodId: UUID_1,
      title: 'Chicken',
      amount: 450,
      categoryId: UUID_2,
      purchaseDate: '2026-02-31',
      purchasedByMemberId: UUID_3,
      paymentSource: 'common_fund',
    });
    expect(invalidCalendarDate.success).toBe(false);

    const validCommon = expenseFormSchema.safeParse({
      periodId: UUID_1,
      title: 'Chicken',
      amount: '450.50',
      categoryId: UUID_2,
      purchaseDate: '2026-12-01',
      purchasedByMemberId: UUID_3,
      paymentSource: 'common_fund',
    });
    expect(validCommon.success).toBe(true);
  });

  test('collectionFormSchema rejects non-positive amounts, impossible dates, and accepts Bangladeshi gateways', () => {
    for (const method of ['cash', 'bkash', 'nagad', 'rocket', 'bank', 'other'] as const) {
      expect(
        collectionFormSchema.safeParse({
          periodId: UUID_1,
          memberId: UUID_2,
          amount: 2500,
          collectionDate: '2026-12-01',
          paymentMethod: method,
        }).success
      ).toBe(true);
    }

    expect(
      collectionFormSchema.safeParse({
        periodId: UUID_1,
        memberId: UUID_2,
        amount: 2500,
        collectionDate: '2026-12-01',
        paymentMethod: 'touch_n_go',
      }).success
    ).toBe(false);

    expect(
      collectionFormSchema.safeParse({
        periodId: UUID_1,
        memberId: UUID_2,
        amount: 0,
        collectionDate: '2026-12-01',
        paymentMethod: 'cash',
      }).success
    ).toBe(false);

    expect(
      collectionFormSchema.safeParse({
        periodId: UUID_1,
        memberId: UUID_2,
        amount: 5000,
        collectionDate: '2026-13-45',
        paymentMethod: 'bkash',
      }).success
    ).toBe(false);
  });

  test('meal schemas allow only 0, 0.5, 1, 1.5, 2 and valid calendar dates', () => {
    for (const q of [0, 0.5, 1, 1.5, 2]) {
      expect(mealQuantitySchema.safeParse(q).success).toBe(true);
    }
    expect(mealQuantitySchema.safeParse(0.3).success).toBe(false);
    expect(mealQuantitySchema.safeParse(3).success).toBe(false);
    expect(mealQuantitySchema.safeParse(-1).success).toBe(false);

    expect(
      upsertMealEntrySchema.safeParse({
        periodId: UUID_1,
        memberId: UUID_2,
        mealDate: '2026-02-30',
        mealType: 'lunch',
        quantity: 1,
      }).success
    ).toBe(false);
  });

  test('house, category, and reopenPeriod schemas enforce constraints', () => {
    expect(createHouseSchema.safeParse({ name: 'Green Mess' }).success).toBe(true);
    expect(createCategorySchema.safeParse({ name: 'Rice', color: 'not-hex' }).success).toBe(false);
    expect(reopenPeriodSchema.safeParse({ periodId: UUID_1, reason: 'fix' }).success).toBe(false);
    expect(
      reopenPeriodSchema.safeParse({
        periodId: UUID_1,
        reason: 'Correction for missed bazar receipt',
      }).success
    ).toBe(true);
  });
});

describe('Security: Open-Redirect Guard', () => {
  test('allows valid internal app paths and query strings', () => {
    expect(getSafeRedirectPath('/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('/reports?period=123')).toBe('/reports?period=123');
    expect(getSafeRedirectPath('/expenses#pending')).toBe('/expenses#pending');
  });

  test('blocks external URLs, protocol-relative URLs, backslashes, CRLF, and unknown paths', () => {
    expect(getSafeRedirectPath('https://evil.com')).toBe('/dashboard');
    expect(getSafeRedirectPath('//evil.com')).toBe('/dashboard');
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/dashboard');
    expect(getSafeRedirectPath('/dashboard\r\nSet-Cookie: a=1')).toBe('/dashboard');
    expect(getSafeRedirectPath('/dashboard-evil')).toBe('/dashboard');
    expect(getSafeRedirectPath(undefined)).toBe('/dashboard');
  });
});
