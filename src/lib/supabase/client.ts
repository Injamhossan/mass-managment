'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { getSupabaseConfig } from './config';

let browserClient: SupabaseClient<Database> | null = null;

export function createClient(): SupabaseClient<Database> {
  if (browserClient) return browserClient;
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error(
      'Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured.'
    );
  }
  browserClient = createBrowserClient<Database>(
    config.url,
    config.anonKey
  ) as unknown as SupabaseClient<Database>;
  return browserClient;
}
