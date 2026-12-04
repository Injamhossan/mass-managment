import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

/**
 * Server-only privileged Supabase client using the service role / secret key.
 * NEVER import this module from a Client Component.
 * Always verify the caller's session and active `platform_admins` membership
 * BEFORE performing any query or mutation with this client.
 */
export function createAdminClient(): SupabaseClient<Database> | null {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() must only be called on the server.');
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim();

  if (
    !url ||
    !serviceKey ||
    url.includes('your-project-ref') ||
    serviceKey.includes('your-service-role')
  ) {
    return null;
  }

  return createSupabaseClient<Database>(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function getConfiguredOwnerEmails(): string[] {
  const raw = process.env.PLATFORM_OWNER_EMAILS ?? '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
