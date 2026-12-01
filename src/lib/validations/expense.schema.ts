import { z } from 'zod';
import { isValidIsoDate } from '@/lib/date';

export const expenseFormSchema = z
  .object({
    periodId: z.string().uuid('Invalid monthly period'),
    title: z.string().trim().min(2, 'Expense title is required').max(120),
    amount: z.coerce
      .number()
      .positive('Amount must be greater than zero')
      .max(1000000, 'Amount exceeds maximum limit'),
    categoryId: z.string().uuid('Please select a category'),
    purchaseDate: z.string().refine(isValidIsoDate, 'Select a valid purchase date'),
    purchasedByMemberId: z.string().uuid('Select who purchased the items'),
    paymentSource: z.enum(['personal', 'common_fund']),
    paidByMemberId: z.string().uuid().nullable().optional(),
    paymentMethod: z
      .enum(['cash', 'bkash', 'nagad', 'rocket', 'bank', 'other'])
      .default('cash'),
    isMealRelated: z.boolean().default(true),
    description: z.string().trim().max(500).optional().or(z.literal('')),
    receiptUrl: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) =>
      data.paymentSource === 'common_fund' ||
      (data.paymentSource === 'personal' && Boolean(data.paidByMemberId)),
    {
      message: 'Please select which member paid out of pocket',
      path: ['paidByMemberId'],
    }
  );

export const approvalDecisionSchema = z.object({
  id: z.string().uuid('Invalid record ID'),
  status: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
});

export type ExpenseFormInput = z.infer<typeof expenseFormSchema>;
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;
