import type { Metadata } from 'next';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { SetupRequiredScreen } from '@/components/shared/setup-required';
import { RegisterForm } from '@/features/auth/register-form';

export const metadata: Metadata = {
  title: 'Create Account',
};

export default function RegisterPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }
  return <RegisterForm />;
}
