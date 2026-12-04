'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getPeriodFullDataset } from '@/lib/data/queries';
import { getActiveAuthHouseContext } from '@/lib/platform/guards';
import { handleSafeError, isValidUuid } from '@/lib/security/errors';
import {
  closePeriodSchema,
  createPeriodSchema,
  reopenPeriodSchema,
  type ClosePeriodInput,
  type CreatePeriodInput,
  type ReopenPeriodInput,
} from '@/lib/validations/period.schema';
import type { ActionResult } from '@/types/accounting.types';
import type { Json } from '@/types/database.types';

function revalidateAccountingPaths() {
  revalidatePath('/dashboard');
  revalidatePath('/meals');
  revalidatePath('/expenses');
  revalidatePath('/collections');
  revalidatePath('/accounting');
  revalidatePath('/reports');
  revalidatePath('/history');
  revalidatePath('/settings');
}

export async function createMonthlyPeriodAction(
  input: CreatePeriodInput
): Promise<ActionResult<{ periodId: string }>> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can create monthly periods' };
  }

  const parsed = createPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid period details' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_monthly_period', {
    p_house_id: ctx.house.id,
    p_year: parsed.data.year,
    p_month: parsed.data.month,
    p_notes: parsed.data.notes || null,
  });

  if (error || !data) {
    return {
      success: false,
      error:
        error?.code === '23505'
          ? 'An accounting period for that month already exists.'
          : handleSafeError('createMonthlyPeriodAction', error, 'Failed to create monthly period.'),
    };
  }

  revalidateAccountingPaths();
  return {
    success: true,
    data: { periodId: data.id },
    message: `Created accounting period "${data.label}"`,
  };
}

export async function closeMonthlyPeriodAction(
  input: ClosePeriodInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can close a monthly period' };
  }

  const parsed = closePeriodSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid period' };
  }

  const supabase = await createClient();
  const { data: period } = await supabase
    .from('monthly_periods')
    .select('*')
    .eq('id', parsed.data.periodId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!period) return { success: false, error: 'Monthly period not found' };

  // Compute authoritative Decimal.js settlement snapshot server-side before closing
  const dataset = await getPeriodFullDataset(ctx.house, period);
  const settlementPayload: Json = dataset.accounting.members.map((m) => ({
    member_id: m.memberId,
    total_meals: m.totalMeals,
    meal_rate: dataset.accounting.mealRateExact ?? '',
    meal_cost: m.mealCost,
    shared_cost: m.sharedCost,
    total_allocated_cost: m.totalAllocatedCost,
    approved_contributions: m.approvedContributions,
    personal_expenses_paid: m.personalExpensesPaid,
    net_balance: m.netBalance,
    settlement_status: m.settlementStatus,
  }));

  const { error } = await supabase.rpc('close_monthly_period', {
    p_period_id: period.id,
    p_settlements: settlementPayload,
    p_notes: parsed.data.notes || null,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('closeMonthlyPeriodAction', error, 'Failed to close monthly period.'),
    };
  }

  revalidateAccountingPaths();
  return {
    success: true,
    message: `${period.label} is now closed and locked for members. Final settlements snapshotted.`,
  };
}

export async function reopenMonthlyPeriodAction(
  input: ReopenPeriodInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can reopen a closed month' };
  }

  const parsed = reopenPeriodSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Reopen reason required' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('reopen_monthly_period', {
    p_period_id: parsed.data.periodId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('reopenMonthlyPeriodAction', error, 'Failed to reopen monthly period.'),
    };
  }

  revalidateAccountingPaths();
  return {
    success: true,
    message: 'Monthly period reopened. Reason has been recorded in the audit log.',
  };
}

export async function toggleSettlementPaidAction(
  periodId: string,
  memberId: string,
  isSettled: boolean
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can update settlement status' };
  }
  if (!isValidUuid(periodId) || !isValidUuid(memberId)) {
    return { success: false, error: 'Invalid period or member ID' };
  }

  const supabase = await createClient();
  const { data: period } = await supabase
    .from('monthly_periods')
    .select('*')
    .eq('id', periodId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!period) return { success: false, error: 'Monthly period not found' };

  const dataset = await getPeriodFullDataset(ctx.house, period);
  const memberAcc = dataset.accounting.members.find((m) => m.memberId === memberId);

  const snapshot: Json = memberAcc
    ? {
        total_meals: memberAcc.totalMeals,
        meal_rate: dataset.accounting.mealRateExact ?? '',
        meal_cost: memberAcc.mealCost,
        shared_cost: memberAcc.sharedCost,
        total_allocated_cost: memberAcc.totalAllocatedCost,
        approved_contributions: memberAcc.approvedContributions,
        personal_expenses_paid: memberAcc.personalExpensesPaid,
        net_balance: memberAcc.netBalance,
        settlement_status: memberAcc.settlementStatus,
      }
    : {};

  const { error } = await supabase.rpc('toggle_settlement_paid', {
    p_period_id: periodId,
    p_member_id: memberId,
    p_is_settled: isSettled,
    p_snapshot: snapshot,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('toggleSettlementPaidAction', error, 'Failed to update settlement status.'),
    };
  }

  revalidateAccountingPaths();
  return {
    success: true,
    message: isSettled ? 'Marked settlement as completed' : 'Reverted settlement status to pending',
  };
}
