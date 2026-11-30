import { z } from 'zod';

export const createPeriodSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const closePeriodSchema = z.object({
  periodId: z.string().uuid('Invalid period ID'),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export const reopenPeriodSchema = z.object({
  periodId: z.string().uuid('Invalid period ID'),
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear reason (at least 5 characters) for the audit log')
    .max(400),
});

export type CreatePeriodInput = z.infer<typeof createPeriodSchema>;
export type ClosePeriodInput = z.infer<typeof closePeriodSchema>;
export type ReopenPeriodInput = z.infer<typeof reopenPeriodSchema>;
