'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActiveAuthHouseContext } from '@/lib/platform/guards';
import { handleSafeError, isValidUuid } from '@/lib/security/errors';
import {
  bulkDailyMealsSchema,
  upsertMealEntrySchema,
  type BulkDailyMealsInput,
  type UpsertMealEntryInput,
} from '@/lib/validations/meal.schema';
import type { ActionResult } from '@/types/accounting.types';

function revalidateMealDependents() {
  revalidatePath('/meals');
  revalidatePath('/dashboard');
  revalidatePath('/accounting');
  revalidatePath('/reports');
  revalidatePath('/history');
}

export async function upsertMealEntryAction(
  input: UpsertMealEntryInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  const parsed = upsertMealEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid meal entry' };
  }

  if (!ctx.isAdmin && parsed.data.memberId !== ctx.currentMember.id) {
    return {
      success: false,
      error: 'Members can only add or update their own meal entries',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('meal_entries').upsert(
    {
      house_id: ctx.house.id,
      period_id: parsed.data.periodId,
      member_id: parsed.data.memberId,
      meal_date: parsed.data.mealDate,
      meal_type: parsed.data.mealType,
      quantity: parsed.data.quantity,
      note: parsed.data.note || null,
      updated_by: ctx.userId,
    },
    {
      onConflict: 'house_id,member_id,meal_date,meal_type',
    }
  );

  if (error) {
    return {
      success: false,
      error: handleSafeError('upsertMealEntryAction', error, 'Failed to save meal entry.'),
    };
  }

  revalidateMealDependents();
  return { success: true, message: 'Meal entry saved' };
}

export async function saveBulkDailyMealsAction(
  input: BulkDailyMealsInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  const parsed = bulkDailyMealsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid meal entries' };
  }

  // Enforce ownership server-side: non-admins can only submit their own row
  const allowedRows = ctx.isAdmin
    ? parsed.data.rows
    : parsed.data.rows.filter((r) => r.memberId === ctx.currentMember.id);

  if (allowedRows.length === 0) {
    return { success: false, error: 'No permitted meal entries to save' };
  }

  const upsertPayload = allowedRows.flatMap((row) => [
    {
      house_id: ctx.house.id,
      period_id: parsed.data.periodId,
      member_id: row.memberId,
      meal_date: parsed.data.mealDate,
      meal_type: 'breakfast' as const,
      quantity: row.breakfast,
      note: row.note || null,
      updated_by: ctx.userId,
    },
    {
      house_id: ctx.house.id,
      period_id: parsed.data.periodId,
      member_id: row.memberId,
      meal_date: parsed.data.mealDate,
      meal_type: 'lunch' as const,
      quantity: row.lunch,
      note: row.note || null,
      updated_by: ctx.userId,
    },
    {
      house_id: ctx.house.id,
      period_id: parsed.data.periodId,
      member_id: row.memberId,
      meal_date: parsed.data.mealDate,
      meal_type: 'dinner' as const,
      quantity: row.dinner,
      note: row.note || null,
      updated_by: ctx.userId,
    },
  ]);

  const supabase = await createClient();
  const { error } = await supabase.from('meal_entries').upsert(upsertPayload, {
    onConflict: 'house_id,member_id,meal_date,meal_type',
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('saveBulkDailyMealsAction', error, 'Failed to save daily meals.'),
    };
  }

  revalidateMealDependents();
  return {
    success: true,
    message: `Saved daily meals for ${allowedRows.length} member${allowedRows.length === 1 ? '' : 's'}`,
  };
}

export async function deleteMealEntryAction(entryId: string): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!isValidUuid(entryId)) return { success: false, error: 'Invalid meal entry ID' };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('meal_entries')
    .select('id, member_id, house_id')
    .eq('id', entryId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!existing) return { success: false, error: 'Meal entry not found' };
  if (!ctx.isAdmin && existing.member_id !== ctx.currentMember.id) {
    return { success: false, error: 'You cannot delete another member’s meal record' };
  }

  const { error } = await supabase
    .from('meal_entries')
    .delete()
    .eq('id', entryId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('deleteMealEntryAction', error, 'Failed to delete meal entry.'),
    };
  }

  revalidateMealDependents();
  return { success: true, message: 'Meal entry deleted' };
}
