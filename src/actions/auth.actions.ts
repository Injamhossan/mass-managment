'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getConfiguredOwnerEmails } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/data/queries';
import { getPlatformSettings } from '@/lib/platform/guards';
import { handleSafeError } from '@/lib/security/errors';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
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

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export async function loginAction(
  input: LoginInput
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid credentials' };
  }

  const ip = await getClientIp();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const limit = checkRateLimit(`login:${ip}:${normalizedEmail}`, 10, FIFTEEN_MINUTES_MS);
  if (!limit.allowed) {
    return {
      success: false,
      error: `Too many sign-in attempts. Please wait ${limit.retryAfterSec} seconds and try again.`,
    };
  }

  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  });

  if (error) {
    console.error('[Hishably Security/Auth] login failed:', {
      code: error.code,
      status: error.status,
    });
    if (error.message.toLowerCase().includes('email not confirmed')) {
      return {
        success: false,
        error: 'Please verify your email address before signing in.',
      };
    }
    return { success: false, error: 'Invalid email or password.' };
  }

  // Determine the cleanest landing route so Website Owners never hit /onboarding
  let redirectTo = '/dashboard';
  const signedInUser = authData.user;
  if (signedInUser) {
    const [{ data: membership }, { data: platformAdmin }] = await Promise.all([
      supabase
        .from('house_members')
        .select('id')
        .eq('user_id', signedInUser.id)
        .limit(1)
        .maybeSingle(),
      supabase
        .from('platform_admins')
        .select('is_active')
        .eq('user_id', signedInUser.id)
        .maybeSingle(),
    ]);

    const isOwnerOrSuperAdmin =
      Boolean(platformAdmin?.is_active) ||
      getConfiguredOwnerEmails().includes(normalizedEmail);

    if (!membership) {
      redirectTo = isOwnerOrSuperAdmin ? '/super-admin' : '/onboarding';
    }
  }

  revalidatePath('/', 'layout');
  return {
    success: true,
    data: { redirectTo },
    message: 'Signed in successfully',
  };
}

export async function registerAction(
  input: RegisterInput
): Promise<ActionResult<{ needsEmailConfirmation: boolean }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid registration data' };
  }

  const ip = await getClientIp();
  const limit = checkRateLimit(`register:${ip}`, 5, FIFTEEN_MINUTES_MS);
  if (!limit.allowed) {
    return {
      success: false,
      error: `Too many registration attempts. Please try again in ${limit.retryAfterSec} seconds.`,
    };
  }

  const platformSettings = await getPlatformSettings();
  if (platformSettings.maintenanceMode) {
    return {
      success: false,
      error: platformSettings.maintenanceMessage,
    };
  }
  if (!platformSettings.allowNewRegistrations) {
    return {
      success: false,
      error: 'New user registrations are currently paused by the site administrator.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone || null,
      },
    },
  });

  if (error) {
    console.error('[Hishably Security/Auth] register failed:', {
      code: error.code,
      status: error.status,
      message: error.message,
    });
    const code = (error.code ?? '').toLowerCase();
    const msg = error.message.toLowerCase();

    if (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      msg.includes('already registered') ||
      msg.includes('already exists')
    ) {
      return {
        success: false,
        error: 'An account with this email already exists. Please sign in instead.',
      };
    }
    if (
      code === 'over_email_send_rate_limit' ||
      code === 'over_request_rate_limit' ||
      msg.includes('rate limit')
    ) {
      return {
        success: false,
        error: 'Too many signup requests right now. Please wait a few minutes and try again.',
      };
    }
    if (code === 'weak_password' || msg.includes('weak password')) {
      return {
        success: false,
        error: 'Password is too weak. Use at least 8 characters with letters and numbers.',
      };
    }
    if (code === 'email_address_invalid' || msg.includes('invalid email')) {
      return {
        success: false,
        error: 'Please enter a valid email address.',
      };
    }
    if (code === 'signup_disabled' || msg.includes('signups not allowed')) {
      return {
        success: false,
        error: 'New registrations are currently disabled.',
      };
    }
    return {
      success: false,
      error: 'Unable to complete registration. Please check your details and try again.',
    };
  }

  // Supabase obfuscated duplicate-signup protection can return a user with empty identities
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      success: false,
      error: 'An account with this email already exists. Please sign in instead.',
    };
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
    return {
      success: false,
      error: handleSafeError('updateProfileAction', error, 'Could not update profile.'),
    };
  }

  revalidatePath('/', 'layout');
  return { success: true, message: 'Profile updated successfully' };
}

export async function changePasswordAction(
  input: ChangePasswordInput
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Unauthorized' };

  const limit = checkRateLimit(`password:${user.id}`, 5, FIFTEEN_MINUTES_MS);
  if (!limit.allowed) {
    return {
      success: false,
      error: `Too many password change attempts. Try again in ${limit.retryAfterSec} seconds.`,
    };
  }

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid password' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    return {
      success: false,
      error: handleSafeError('changePasswordAction', error, 'Could not update password.'),
    };
  }

  return { success: true, message: 'Password updated successfully' };
}
