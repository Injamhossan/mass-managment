'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/data/queries';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type LoginInput,
  type RegisterInput,
  type UpdateProfileInput,
} from '@/lib/validations/auth.schema';
import type { ActionResult } from '@/types/accounting.types';

export async function loginAction(input: LoginInput): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid credentials' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    const msg = error.message.toLowerCase().includes('rate limit')
      ? 'Supabase built-in email limit reached (2 emails/hour on free tier). Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or configure Custom SMTP) to allow instant unlimited signups.'
      : error.message;
    return { success: false, error: msg };
  }

  revalidatePath('/', 'layout');
  return { success: true, message: 'Signed in successfully' };
}

export async function registerAction(
  input: RegisterInput
): Promise<ActionResult<{ needsEmailConfirmation: boolean }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid registration data' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone || null,
      },
    },
  });

  if (error) {
    const msg = error.message.toLowerCase().includes('rate limit')
      ? 'Supabase built-in email limit reached (2 emails/hour on free tier). Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or configure Custom SMTP) to allow instant unlimited signups.'
      : error.message;
    return { success: false, error: msg };
  }

  const needsEmailConfirmation = !data.session;
  revalidatePath('/', 'layout');
  return {
    success: true,
    data: { needsEmailConfirmation },
    message: needsEmailConfirmation
      ? 'Account created! Please check your email to verify your address before signing in.'
      : 'Account created successfully!',
  };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}

export async function updateProfileAction(
  input: UpdateProfileInput
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Unauthorized' };

  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
    })
    .eq('id', user.id);

  if (error) {
    const msg = error.message.toLowerCase().includes('rate limit')
      ? 'Supabase built-in email limit reached (2 emails/hour on free tier). Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or configure Custom SMTP) to allow instant unlimited signups.'
      : error.message;
    return { success: false, error: msg };
  }

  revalidatePath('/', 'layout');
  return { success: true, message: 'Profile updated successfully' };
}

export async function changePasswordAction(
  input: ChangePasswordInput
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Unauthorized' };

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid password' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    const msg = error.message.toLowerCase().includes('rate limit')
      ? 'Supabase built-in email limit reached (2 emails/hour on free tier). Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or configure Custom SMTP) to allow instant unlimited signups.'
      : error.message;
    return { success: false, error: msg };
  }

  return { success: true, message: 'Password updated successfully' };
}
