import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database.types';
import { getSupabaseConfig } from './config';

type CookieToSet = { name: string; value: string; options?: CookieOptions };

export async function createClient(): Promise<SupabaseClient<Database>> {
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error(
      'Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured.'
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where setting cookies is a no-op;
          // session refresh is handled by src/proxy.ts.
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;
}
