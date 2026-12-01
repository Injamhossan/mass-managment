import { z } from 'zod';
import { isValidIsoDate } from '@/lib/date';

export const collectionFormSchema = z.object({
  periodId: z.string().uuid('Invalid monthly period'),
  memberId: z.string().uuid('Please select a member'),
  amount: z.coerce
    .number()
    .positive('Amount must be greater than zero')
    .max(1000000, 'Amount exceeds maximum limit'),
  collectionDate: z.string().refine(isValidIsoDate, 'Select a valid collection date'),
  paymentMethod: z.enum(['cash', 'bkash', 'nagad', 'rocket', 'bank', 'other']),
  transactionRef: z.string().trim().max(100).optional().or(z.literal('')),
  note: z.string().trim().max(400).optional().or(z.literal('')),
  receiptUrl: z.string().trim().max(500).nullable().optional(),
});

export type CollectionFormInput = z.infer<typeof collectionFormSchema>;
