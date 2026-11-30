import { z } from 'zod';

export const createHouseSchema = z.object({
  name: z.string().trim().min(2, 'House name must be at least 2 characters').max(80),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  currencyCode: z.string().trim().min(3).max(5).default('MYR'),
  currencySymbol: z.string().trim().min(1).max(5).default('RM'),
  sharedExpensePolicy: z.enum(['equal_active', 'proportional_meals']).default('equal_active'),
});

export const joinHouseSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .min(5, 'Enter a valid house invite code (e.g. MESS-AB12CD)')
    .max(24),
});

export const updateHouseSchema = createHouseSchema;

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(40),
  isMealRelated: z.boolean().default(true),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Select a valid hex color').default('#2563eb'),
});

export type CreateHouseInput = z.infer<typeof createHouseSchema>;
export type JoinHouseInput = z.infer<typeof joinHouseSchema>;
export type UpdateHouseInput = z.infer<typeof updateHouseSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
