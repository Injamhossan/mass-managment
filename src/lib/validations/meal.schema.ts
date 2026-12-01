import { z } from 'zod';
import { isValidIsoDate } from '@/lib/date';

const allowedQuantities = [0, 0.5, 1, 1.5, 2] as const;

export const mealQuantitySchema = z
  .coerce
  .number()
  .refine(
    (v): v is (typeof allowedQuantities)[number] =>
      allowedQuantities.includes(v as (typeof allowedQuantities)[number]),
    'Meal quantity must be 0, 0.5, 1, 1.5, or 2'
  );

export const upsertMealEntrySchema = z.object({
  periodId: z.string().uuid('Invalid monthly period'),
  memberId: z.string().uuid('Invalid member'),
  mealDate: z.string().refine(isValidIsoDate, 'Invalid date'),
  mealType: z.enum(['breakfast', 'lunch', 'dinner']),
  quantity: mealQuantitySchema,
  note: z.string().trim().max(200).optional().or(z.literal('')),
});

export const bulkDailyMealsSchema = z.object({
  periodId: z.string().uuid('Invalid monthly period'),
  mealDate: z.string().refine(isValidIsoDate, 'Invalid date'),
  rows: z.array(
    z.object({
      memberId: z.string().uuid(),
      breakfast: mealQuantitySchema,
      lunch: mealQuantitySchema,
      dinner: mealQuantitySchema,
      note: z.string().trim().max(200).optional().or(z.literal('')),
    })
  ),
});

export type UpsertMealEntryInput = z.infer<typeof upsertMealEntrySchema>;
export type BulkDailyMealsInput = z.infer<typeof bulkDailyMealsSchema>;
