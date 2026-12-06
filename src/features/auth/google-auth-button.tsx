'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { buildOAuthCallbackUrl } from '@/lib/security/oauth';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

function GoogleMark() {
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1C6.22 6.87 8.87 4.76 12 4.76Z"
      />
    </svg>
  );
}

interface GoogleAuthButtonProps {
  mode: 'login' | 'register';
  nextPath?: string;
  disabled?: boolean;
  onError?: (message: string) => void;
}

export function GoogleAuthButton({
  mode,
  nextPath,
  disabled = false,
  onError,
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = buildOAuthCallbackUrl(window.location.origin, {
        mode,
        nextPath,
      });

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        const lower = error.message.toLowerCase();
        const friendly =
          lower.includes('provider is not enabled') ||
          lower.includes('unsupported provider')
            ? 'Google sign-in is not enabled yet in Supabase Auth settings.'
            : 'Could not start Google sign-in. Please try again.';
        onError?.(friendly);
        toast.error(friendly);
        setLoading(false);
      }
    } catch {
      const friendly = 'Unable to connect to Google sign-in right now.';
      onError?.(friendly);
      toast.error(friendly);
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full bg-card hover:bg-secondary/70 border-border/80 font-medium"
      disabled={disabled || loading}
      onClick={() => void handleGoogleSignIn()}
    >
      {loading ? <Spinner className="h-4 w-4" /> : <GoogleMark />}
      <span>Continue with Google</span>
    </Button>
  );
}
