import { z } from 'zod';

export const memberFormSchema = z.object({
  displayName: z.string().trim().min(2, 'Member name is required').max(80),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  roomNumber: z.string().trim().max(20).optional().or(z.literal('')),
  joinedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .optional(),
});

export const assignMemberAccountSchema = z.object({
  memberId: z.string().uuid('Invalid member ID'),
  email: z.string().trim().email('Enter a valid email address').or(z.literal('')),
});

export type MemberFormInput = z.infer<typeof memberFormSchema>;
export type AssignMemberAccountInput = z.infer<typeof assignMemberAccountSchema>;
