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
  collectionFormSchema,
  type CollectionFormInput,
} from '@/lib/validations/collection.schema';
import {
  approvalDecisionSchema,
  type ApprovalDecisionInput,
} from '@/lib/validations/expense.schema';
import type { ActionResult } from '@/types/accounting.types';

function revalidateCollectionDependents() {
  revalidatePath('/collections');
  revalidatePath('/dashboard');
  revalidatePath('/accounting');
  revalidatePath('/reports');
  revalidatePath('/history');
}

export async function createCollectionAction(
  input: CollectionFormInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  const parsed = collectionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid collection details',
    };
  }

  const data = parsed.data;
  const memberId = ctx.isAdmin ? data.memberId : ctx.currentMember.id;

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
  const { error } = await supabase.from('collections').insert({
    house_id: ctx.house.id,
    period_id: data.periodId,
    member_id: memberId,
    amount: data.amount.toFixed(2),
    collection_date: data.collectionDate,
    payment_method: data.paymentMethod,
    transaction_ref: data.transactionRef || null,
    note: data.note || null,
    receipt_url: safeReceiptPath,
    recorded_by: ctx.userId,
    status: ctx.isAdmin ? 'approved' : 'pending',
    approved_by: ctx.isAdmin ? ctx.userId : null,
    approved_at: ctx.isAdmin ? new Date().toISOString() : null,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('createCollectionAction', error, 'Failed to record collection.'),
    };
  }

  revalidateCollectionDependents();
  return {
    success: true,
    message: ctx.isAdmin
      ? 'Payment collection recorded and approved'
      : 'Payment submitted — it will update your balance once approved by the House Admin',
  };
}

export async function updateCollectionAction(
  collectionId: string,
  input: CollectionFormInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!isValidUuid(collectionId)) {
    return { success: false, error: 'Invalid collection ID' };
  }

  const parsed = collectionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid collection details',
    };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('collections')
    .select('*')
    .eq('id', collectionId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!existing) return { success: false, error: 'Collection record not found' };

  if (!ctx.isAdmin) {
    if (existing.recorded_by !== ctx.userId || existing.status !== 'pending') {
      return {
        success: false,
        error: 'Members can only edit their own pending payment submissions',
      };
    }
  }

  const data = parsed.data;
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
    .from('collections')
    .update({
      member_id: ctx.isAdmin ? data.memberId : ctx.currentMember.id,
      amount: data.amount.toFixed(2),
      collection_date: data.collectionDate,
      payment_method: data.paymentMethod,
      transaction_ref: data.transactionRef || null,
      note: data.note || null,
      receipt_url: updatedReceiptPath,
    })
    .eq('id', collectionId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('updateCollectionAction', error, 'Failed to update collection.'),
    };
  }

  revalidateCollectionDependents();
  return { success: true, message: 'Collection record updated' };
}

export async function deleteCollectionAction(
  collectionId: string
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!isValidUuid(collectionId)) {
    return { success: false, error: 'Invalid collection ID' };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('collections')
    .select('id, recorded_by, status')
    .eq('id', collectionId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!existing) return { success: false, error: 'Collection record not found' };
  if (!ctx.isAdmin && (existing.recorded_by !== ctx.userId || existing.status !== 'pending')) {
    return { success: false, error: 'You cannot delete this collection record' };
  }

  const { error } = await supabase
    .from('collections')
    .delete()
    .eq('id', collectionId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('deleteCollectionAction', error, 'Failed to delete collection.'),
    };
  }

  revalidateCollectionDependents();
  return { success: true, message: 'Collection deleted' };
}

export async function decideCollectionApprovalAction(
  input: ApprovalDecisionInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can approve or reject collections' };
  }

  const parsed = approvalDecisionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid approval input' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('approve_or_reject_collection', {
    p_collection_id: parsed.data.id,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason || null,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('decideCollectionApprovalAction', error, 'Approval update failed.'),
    };
  }

  revalidateCollectionDependents();
  return {
    success: true,
    message:
      parsed.data.status === 'approved'
        ? 'Collection approved and credited to house balance'
        : 'Collection rejected',
  };
}
