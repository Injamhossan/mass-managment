'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { AlertCircle, Eye, EyeOff, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { loginSchema, type LoginInput } from '@/lib/validations/auth.schema';
import { loginAction } from '@/actions/auth.actions';
import { getSafeRedirectPath } from '@/lib/security/redirect';
import { BrandLogo } from '@/components/shared/brand-logo';
import { GoogleAuthButton } from '@/features/auth/google-auth-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function LoginForm({
  nextPath,
  initialError = null,
}: {
  nextPath?: string;
  initialError?: string | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(initialError);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: standardSchemaResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = (values: LoginInput) => {
    setServerError(null);
    startTransition(async () => {
      try {
        const result = await loginAction(values);
        if (!result.success) {
          const msg = result.error ?? 'Failed to sign in';
          setServerError(msg);
          toast.error(msg);
          return;
        }
        toast.success('Welcome back!');
        const destination = nextPath
          ? getSafeRedirectPath(nextPath)
          : getSafeRedirectPath(result.data?.redirectTo ?? '/dashboard');
        window.location.assign(destination);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach authentication server';
        setServerError(msg);
        toast.error(msg);
      }
    });
  };

  return (
    <Card className="w-full max-w-[420px] rounded-3xl border-border/60 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10">
      <CardHeader className="space-y-3 pb-4 text-center items-center">
        <BrandLogo size={46} className="shadow-xs" />
        <div className="space-y-1">
          <CardTitle className="text-2xl font-semibold tracking-[-0.024em]">
            Sign in to Hishably
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm leading-relaxed">
            Access your house meals, bazar ledger, and monthly settlements.
          </CardDescription>
        </div>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl bg-red-500/[0.09] px-3.5 py-3 text-xs text-red-700 dark:bg-red-500/[0.14] dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-0.5">
                <p className="font-semibold">Sign-in failed</p>
                <p>{serverError}</p>
              </div>
            </div>
          )}

          <GoogleAuthButton
            mode="login"
            nextPath={nextPath}
            disabled={isPending}
            onError={(msg) => setServerError(msg)}
          />

          <div className="relative flex items-center py-0.5">
            <span className="w-full border-t border-border/70" />
            <span className="shrink-0 px-3 text-[11px] font-medium text-muted-foreground">
              or continue with email
            </span>
            <span className="w-full border-t border-border/70" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              {...register('email')}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="pr-10"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-secondary hover:text-foreground active:scale-95 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full mt-1" disabled={isPending}>
            {isPending ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign In
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-center border-t border-border/60 py-4 text-sm text-muted-foreground">
        Don&apos;t have an account?{' '}
        <Link
          href="/register"
          className="ml-1 font-medium text-primary hover:underline underline-offset-4"
        >
          Create account
        </Link>
      </CardFooter>
    </Card>
  );
}
