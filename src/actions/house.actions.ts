'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  getCurrentUser,
  PERIOD_COOKIE_NAME,
} from '@/lib/data/queries';
import {
  getActiveAuthHouseContext,
  getPlatformAdminContext,
  getPlatformSettings,
  getUserAccountControl,
  resolveFeaturePermission,
} from '@/lib/platform/guards';
import { handleSafeError, isValidUuid } from '@/lib/security/errors';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import {
  createCategorySchema,
  createHouseSchema,
  joinHouseSchema,
  updateHouseSchema,
  type CreateCategoryInput,
  type CreateHouseInput,
  type JoinHouseInput,
  type UpdateHouseInput,
} from '@/lib/validations/house.schema';
import { slugify } from '@/lib/utils';
import type { ActionResult } from '@/types/accounting.types';

function revalidateAllDashboardPaths() {
  revalidatePath('/dashboard');
  revalidatePath('/meals');
  revalidatePath('/expenses');
  revalidatePath('/collections');
  revalidatePath('/members');
  revalidatePath('/accounting');
  revalidatePath('/reports');
  revalidatePath('/history');
  revalidatePath('/settings');
}

export async function createHouseAction(
  input: CreateHouseInput
): Promise<ActionResult<{ houseId: string }>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in first' };

  const [settings, platformAdmin, userControl] = await Promise.all([
    getPlatformSettings(),
    getPlatformAdminContext(),
    getUserAccountControl(user.id),
  ]);

  if (!platformAdmin && userControl?.is_suspended) {
    return {
      success: false,
      error: userControl.suspended_reason || 'Your account is currently suspended.',
    };
  }

  const canCreate = resolveFeaturePermission({
    globalAllowed: settings.allowHouseCreation,
    userAllowed: userControl?.can_create_house,
    isPlatformAdmin: Boolean(platformAdmin),
  });
  if (!canCreate) {
    return {
      success: false,
      error: 'Creating new houses is currently disabled by the site administrator.',
    };
  }

  const parsed = createHouseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid house details' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_house_with_admin', {
    p_name: parsed.data.name,
    p_address: parsed.data.address || null,
    p_currency_code: parsed.data.currencyCode,
    p_currency_symbol: parsed.data.currencySymbol,
    p_shared_expense_policy: parsed.data.sharedExpensePolicy,
  });

  if (error || !data) {
    return {
      success: false,
      error: handleSafeError('createHouseAction', error, 'Failed to create house.'),
    };
  }

  revalidatePath('/', 'layout');
  return {
    success: true,
    data: { houseId: data.id },
    message: `House "${data.name}" created successfully!`,
  };
}

export async function joinHouseAction(
  input: JoinHouseInput
): Promise<ActionResult<{ houseName: string }>> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in first' };

  const [settings, platformAdmin, userControl] = await Promise.all([
    getPlatformSettings(),
    getPlatformAdminContext(),
    getUserAccountControl(user.id),
  ]);

  if (!platformAdmin && userControl?.is_suspended) {
    return {
      success: false,
      error: userControl.suspended_reason || 'Your account is currently suspended.',
    };
  }
  if (!platformAdmin && !settings.allowHouseJoins) {
    return {
      success: false,
      error: 'Joining houses via invite code is currently paused by the site administrator.',
    };
  }

  const ip = await getClientIp();
  const limit = checkRateLimit(`join-house:${user.id}:${ip}`, 8, 15 * 60 * 1000);
  if (!limit.allowed) {
    return {
      success: false,
      error: `Too many invite code attempts. Please wait ${limit.retryAfterSec} seconds and try again.`,
    };
  }

  const parsed = joinHouseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid invite code' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('join_house_by_invite_code', {
    p_invite_code: parsed.data.inviteCode.trim().toUpperCase(),
  });

  if (error || !data) {
    return {
      success: false,
      error: handleSafeError('joinHouseAction', error, 'Invalid or expired invite code.'),
    };
  }

  revalidatePath('/', 'layout');
  return {
    success: true,
    data: { houseName: data.name },
    message: `Joined "${data.name}" successfully!`,
  };
}

export async function updateHouseSettingsAction(
  input: UpdateHouseInput,
  currentPeriodId?: string
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can update house settings' };
  }

  const parsed = updateHouseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid settings' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('houses')
    .update({
      name: parsed.data.name,
      address: parsed.data.address || null,
      currency_code: parsed.data.currencyCode,
      currency_symbol: parsed.data.currencySymbol,
      shared_expense_policy: parsed.data.sharedExpensePolicy,
    })
    .eq('id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('updateHouseSettingsAction', error, 'Failed to update settings.'),
    };
  }

  // Also sync active open period's policy if requested so accounting updates immediately
  if (currentPeriodId && isValidUuid(currentPeriodId)) {
    await supabase
      .from('monthly_periods')
      .update({ shared_expense_policy: parsed.data.sharedExpensePolicy })
      .eq('id', currentPeriodId)
      .eq('house_id', ctx.house.id)
      .eq('status', 'open');
  }

  revalidateAllDashboardPaths();
  return { success: true, message: 'House settings updated' };
}

export async function regenerateInviteCodeAction(): Promise<
  ActionResult<{ inviteCode: string }>
> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can regenerate invite codes' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('regenerate_invite_code', {
    p_house_id: ctx.house.id,
  });

  if (error || !data) {
    return {
      success: false,
      error: handleSafeError('regenerateInviteCodeAction', error, 'Failed to regenerate code.'),
    };
  }

  revalidatePath('/members');
  revalidatePath('/settings');
  return {
    success: true,
    data: { inviteCode: data },
    message: 'New house invite code generated',
  };
}

export async function toggleCategoryMealRelatedAction(
  categoryId: string,
  isMealRelated: boolean
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can update expense categories' };
  }
  if (!isValidUuid(categoryId)) {
    return { success: false, error: 'Invalid category ID' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('expense_categories')
    .update({ is_meal_related: isMealRelated })
    .eq('id', categoryId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('toggleCategoryMealRelatedAction', error, 'Failed to update category.'),
    };
  }

  revalidatePath('/settings');
  revalidatePath('/expenses');
  return { success: true, message: 'Category allocation default updated' };
}

export async function createCustomCategoryAction(
  input: CreateCategoryInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can add categories' };
  }

  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid category' };
  }

  const slug = slugify(parsed.data.name) || `custom_${Date.now()}`;
  const supabase = await createClient();
  const { error } = await supabase.from('expense_categories').insert({
    house_id: ctx.house.id,
    name: parsed.data.name,
    slug,
    is_meal_related: parsed.data.isMealRelated,
    color: parsed.data.color,
    sort_order: 50,
    is_system: false,
  });

  if (error) {
    return {
      success: false,
      error:
        error.code === '23505'
          ? 'A category with this name already exists'
          : handleSafeError('createCustomCategoryAction', error, 'Failed to add category.'),
    };
  }

  revalidatePath('/settings');
  revalidatePath('/expenses');
  return { success: true, message: `Category "${parsed.data.name}" added` };
}

export async function deleteCustomCategoryAction(
  categoryId: string
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can delete custom categories' };
  }
  if (!isValidUuid(categoryId)) {
    return { success: false, error: 'Invalid category ID' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('expense_categories')
    .delete()
    .eq('id', categoryId)
    .eq('house_id', ctx.house.id)
    .eq('is_system', false);

  if (error) {
    return {
      success: false,
      error:
        error.code === '23503'
          ? 'Cannot delete a category that already has expenses recorded under it.'
          : handleSafeError('deleteCustomCategoryAction', error, 'Failed to delete category.'),
    };
  }

  revalidatePath('/settings');
  revalidatePath('/expenses');
  return { success: true, message: 'Custom category removed' };
}

export async function selectActivePeriodCookieAction(
  periodId: string
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };

  if (!isValidUuid(periodId)) {
    return { success: false, error: 'Invalid monthly period ID' };
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from('monthly_periods')
    .select('id')
    .eq('id', periodId)
    .eq('house_id', ctx.house.id)
    .maybeSingle();

  if (!data) {
    return { success: false, error: 'Monthly period not found for your house' };
  }

  const cookieStore = await cookies();
  cookieStore.set(PERIOD_COOKIE_NAME, periodId, {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 90,
  });

  revalidateAllDashboardPaths();
  return { success: true };
}
