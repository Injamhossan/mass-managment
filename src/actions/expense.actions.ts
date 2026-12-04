'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActiveAuthHouseContext } from '@/lib/platform/guards';
import {
  handleSafeError,
  isValidUuid,
  validateReceiptPath,
} from '@/lib/security/errors';
import {
  approvalDecisionSchema,
  expenseFormSchema,
  type ApprovalDecisionInput,
  type ExpenseFormInput,
} from '@/lib/validations/expense.schema';
import type { ActionResult } from '@/types/accounting.types';

function revalidateExpenseDependents() {
  revalidatePath('/expenses');
  revalidatePath('/dashboard');
  revalidatePath('/accounting');
  revalidatePath('/reports');
  revalidatePath('/history');
}

export async function createExpenseAction(
  input: ExpenseFormInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  const parsed = expenseFormSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid expense details' };
  }

  const data = parsed.data;
  const purchasedById = ctx.isAdmin ? data.purchasedByMemberId : ctx.currentMember.id;
  const paidById =
    data.paymentSource === 'common_fund'
      ? null
      : ctx.isAdmin
        ? data.paidByMemberId ?? purchasedById
        : ctx.currentMember.id;

  let safeReceiptPath: string | null = null;
  try {
    safeReceiptPath = validateReceiptPath(data.receiptUrl, ctx.house.id);
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Invalid receipt path',
    };
  }

  const supabase = await createClient();

  // Normal members cannot override category meal-eligibility rules server-side
  let resolvedMealRelated = data.isMealRelated;
  if (!ctx.isAdmin) {
    const { data: cat } = await supabase
      .from('expense_categories')
      .select('is_meal_related')
      .eq('id', data.categoryId)
      .eq('house_id', ctx.house.id)
      .single();
    resolvedMealRelated = cat?.is_meal_related ?? true;
  }

  const { error } = await supabase.from('expenses').insert({
    house_id: ctx.house.id,
    period_id: data.periodId,
    category_id: data.categoryId,
    title: data.title,
    amount: data.amount.toFixed(2),
    purchase_date: data.purchaseDate,
    purchased_by_member_id: purchasedById,
    payment_source: data.paymentSource,
    paid_by_member_id: paidById,
    payment_method: data.paymentMethod,
    is_meal_related: resolvedMealRelated,
    description: data.description || null,
    receipt_url: safeReceiptPath,
    status: ctx.isAdmin ? 'approved' : 'pending',
    submitted_by: ctx.userId,
    approved_by: ctx.isAdmin ? ctx.userId : null,
    approved_at: ctx.isAdmin ? new Date().toISOString() : null,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('createExpenseAction', error, 'Failed to save expense.'),
    };
  }

  revalidateExpenseDependents();
  return {
    success: true,
    message: ctx.isAdmin
      ? 'Expense recorded and approved'
      : 'Expense submitted for House Admin approval',
  };
}

export async function updateExpenseAction(
  expenseId: string,
  input: ExpenseFormInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!isValidUuid(expenseId)) return { success: false, error: 'Invalid expense ID' };

  const parsed = expenseFormSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid expense details' };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('expenses')
    .select('*')
    .eq('id', expenseId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!existing) return { success: false, error: 'Expense record not found' };

  if (!ctx.isAdmin) {
    if (existing.submitted_by !== ctx.userId || existing.status !== 'pending') {
      return {
        success: false,
        error: 'Members can only edit their own pending expense submissions',
      };
    }
  }

  const data = parsed.data;
  const purchasedById = ctx.isAdmin ? data.purchasedByMemberId : ctx.currentMember.id;
  const paidById =
    data.paymentSource === 'common_fund'
      ? null
      : ctx.isAdmin
        ? data.paidByMemberId ?? purchasedById
        : ctx.currentMember.id;

  let resolvedMealRelated = data.isMealRelated;
  if (!ctx.isAdmin) {
    const { data: cat } = await supabase
      .from('expense_categories')
      .select('is_meal_related')
      .eq('id', data.categoryId)
      .eq('house_id', ctx.house.id)
      .single();
    resolvedMealRelated = cat?.is_meal_related ?? existing.is_meal_related;
  }

  let updatedReceiptPath = existing.receipt_url;
  if (data.receiptUrl !== undefined) {
    try {
      updatedReceiptPath = validateReceiptPath(data.receiptUrl, ctx.house.id);
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Invalid receipt path',
      };
    }
  }

  const { error } = await supabase
    .from('expenses')
    .update({
      category_id: data.categoryId,
      title: data.title,
      amount: data.amount.toFixed(2),
      purchase_date: data.purchaseDate,
      purchased_by_member_id: purchasedById,
      payment_source: data.paymentSource,
      paid_by_member_id: paidById,
      payment_method: data.paymentMethod,
      is_meal_related: resolvedMealRelated,
      description: data.description || null,
      receipt_url: updatedReceiptPath,
    })
    .eq('id', expenseId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('updateExpenseAction', error, 'Failed to update expense.'),
    };
  }

  revalidateExpenseDependents();
  return { success: true, message: 'Expense updated' };
}

export async function deleteExpenseAction(expenseId: string): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!isValidUuid(expenseId)) return { success: false, error: 'Invalid expense ID' };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('expenses')
    .select('id, submitted_by, status')
    .eq('id', expenseId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!existing) return { success: false, error: 'Expense not found' };
  if (!ctx.isAdmin && (existing.submitted_by !== ctx.userId || existing.status !== 'pending')) {
    return { success: false, error: 'You do not have permission to delete this expense' };
  }

  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('deleteExpenseAction', error, 'Failed to delete expense.'),
    };
  }

  revalidateExpenseDependents();
  return { success: true, message: 'Expense deleted' };
}

export async function decideExpenseApprovalAction(
  input: ApprovalDecisionInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can approve or reject expenses' };
  }

  const parsed = approvalDecisionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid approval input' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('approve_or_reject_expense', {
    p_expense_id: parsed.data.id,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason || null,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('decideExpenseApprovalAction', error, 'Approval update failed.'),
    };
  }

  revalidateExpenseDependents();
  return {
    success: true,
    message:
      parsed.data.status === 'approved'
        ? 'Expense approved and included in accounting'
        : 'Expense rejected',
  };
}
