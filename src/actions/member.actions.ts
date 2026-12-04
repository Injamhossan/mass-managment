'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActiveAuthHouseContext } from '@/lib/platform/guards';
import { handleSafeError, isValidUuid } from '@/lib/security/errors';
import {
  assignMemberAccountSchema,
  memberFormSchema,
  type AssignMemberAccountInput,
  type MemberFormInput,
} from '@/lib/validations/member.schema';
import type { ActionResult } from '@/types/accounting.types';

function revalidateMemberViews() {
  revalidatePath('/members');
  revalidatePath('/dashboard');
  revalidatePath('/meals');
  revalidatePath('/expenses');
  revalidatePath('/collections');
  revalidatePath('/accounting');
  revalidatePath('/reports');
}

export async function addMemberAction(input: MemberFormInput): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can add members' };
  }

  const parsed = memberFormSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid member data' };
  }

  const cleanEmail = parsed.data.email?.trim().toLowerCase() || null;
  const supabase = await createClient();

  const { data: inserted, error } = await supabase
    .from('house_members')
    .insert({
      house_id: ctx.house.id,
      display_name: parsed.data.displayName,
      email: cleanEmail,
      phone: parsed.data.phone || null,
      room_number: parsed.data.roomNumber || null,
      role: 'member',
      status: 'active',
      joined_at: parsed.data.joinedAt || new Date().toISOString().slice(0, 10),
    })
    .select('*')
    .single();

  if (error || !inserted) {
    return {
      success: false,
      error:
        error?.code === '23505'
          ? 'A member with this email already exists in your house.'
          : handleSafeError('addMemberAction', error, 'Failed to add member.'),
    };
  }

  // If email matches an existing registered Hishably account, link immediately
  if (cleanEmail) {
    await supabase.rpc('assign_member_account', {
      p_member_id: inserted.id,
      p_email: cleanEmail,
    });
  }

  revalidateMemberViews();
  return { success: true, message: `${parsed.data.displayName} added to the house` };
}

export async function updateMemberAction(
  memberId: string,
  input: MemberFormInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can edit member details' };
  }
  if (!isValidUuid(memberId)) return { success: false, error: 'Invalid member ID' };

  const parsed = memberFormSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid member data' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('house_members')
    .update({
      display_name: parsed.data.displayName,
      phone: parsed.data.phone || null,
      room_number: parsed.data.roomNumber || null,
      joined_at: parsed.data.joinedAt,
    })
    .eq('id', memberId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('updateMemberAction', error, 'Failed to update member.'),
    };
  }

  if (parsed.data.email !== undefined) {
    const res = await supabase.rpc('assign_member_account', {
      p_member_id: memberId,
      p_email: parsed.data.email.trim().toLowerCase(),
    });
    if (res.error) {
      return {
        success: false,
        error: handleSafeError('updateMemberAction.assignAccount', res.error, 'Failed to link email.'),
      };
    }
  }

  revalidateMemberViews();
  return { success: true, message: 'Member details updated' };
}

export async function assignMemberAccountAction(
  input: AssignMemberAccountInput
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can assign login accounts' };
  }

  const parsed = assignMemberAccountSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid email' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('assign_member_account', {
    p_member_id: parsed.data.memberId,
    p_email: parsed.data.email,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('assignMemberAccountAction', error, 'Failed to assign account.'),
    };
  }

  revalidateMemberViews();
  return {
    success: true,
    message: data?.user_id
      ? 'Login account matched and linked immediately!'
      : 'Email assigned. The member will auto-link as soon as they register with this email.',
  };
}

export async function toggleMemberStatusAction(
  memberId: string,
  nextStatus: 'active' | 'inactive'
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can change member status' };
  }
  if (!isValidUuid(memberId)) return { success: false, error: 'Invalid member ID' };

  const supabase = await createClient();
  const { data: target } = await supabase
    .from('house_members')
    .select('role')
    .eq('id', memberId)
    .eq('house_id', ctx.house.id)
    .single();

  if (!target) return { success: false, error: 'Member not found' };
  if (target.role === 'admin' && nextStatus === 'inactive') {
    return { success: false, error: 'The primary House Admin cannot be deactivated' };
  }

  const { error } = await supabase
    .from('house_members')
    .update({
      status: nextStatus,
      deactivated_at: nextStatus === 'inactive' ? new Date().toISOString() : null,
    })
    .eq('id', memberId)
    .eq('house_id', ctx.house.id);

  if (error) {
    return {
      success: false,
      error: handleSafeError('toggleMemberStatusAction', error, 'Failed to update member status.'),
    };
  }

  revalidateMemberViews();
  return {
    success: true,
    message: nextStatus === 'active' ? 'Member reactivated' : 'Member deactivated',
  };
}

export async function removeMemberAction(memberId: string): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only the House Admin can remove members' };
  }
  if (!isValidUuid(memberId)) return { success: false, error: 'Invalid member ID' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('remove_house_member', {
    p_member_id: memberId,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('removeMemberAction', error, 'Failed to remove member.'),
    };
  }

  revalidateMemberViews();
  const result = data as { message?: string } | null;
  return { success: true, message: result?.message ?? 'Member updated' };
}

export async function setMemberRoleAction(
  memberId: string,
  nextRole: 'admin' | 'member'
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only a House Admin can manage admin permissions' };
  }
  if (!isValidUuid(memberId)) return { success: false, error: 'Invalid member ID' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('set_member_role', {
    p_member_id: memberId,
    p_new_role: nextRole,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('setMemberRoleAction', error, 'Failed to update member role.'),
    };
  }

  revalidatePath('/', 'layout');
  revalidateMemberViews();
  return {
    success: true,
    message:
      nextRole === 'admin'
        ? `Granted Admin power to ${data?.display_name ?? 'member'}`
        : `Revoked Admin power from ${data?.display_name ?? 'member'}`,
  };
}

export async function transferHouseAdminAction(
  targetMemberId: string
): Promise<ActionResult> {
  const ctx = await getActiveAuthHouseContext();
  if (!ctx) return { success: false, error: 'Unauthorized' };
  if (!ctx.isAdmin) {
    return { success: false, error: 'Only a House Admin can transfer admin power' };
  }
  if (!isValidUuid(targetMemberId)) return { success: false, error: 'Invalid member ID' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('transfer_house_admin', {
    p_target_member_id: targetMemberId,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('transferHouseAdminAction', error, 'Failed to transfer admin power.'),
    };
  }

  revalidatePath('/', 'layout');
  revalidateMemberViews();
  return {
    success: true,
    message: `Transferred House Admin power to ${data?.display_name ?? 'member'}. You are now a normal member.`,
  };
}
