'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { AlertCircle, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { loginSchema, type LoginInput } from '@/lib/validations/auth.schema';
import { loginAction } from '@/actions/auth.actions';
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

const ALLOWED_REDIRECT_PREFIXES = [
  '/dashboard',
  '/meals',
  '/expenses',
  '/collections',
  '/members',
  '/accounting',
  '/reports',
  '/history',
  '/settings',
  '/onboarding',
];

function getSafeRedirectPath(nextPath?: string): string {
  if (!nextPath) return '/dashboard';
  // Prevent protocol-relative (//evil.com), backslash (/\evil.com), or control-char open redirects
  if (!nextPath.startsWith('/') || nextPath.startsWith('//') || nextPath.includes('\\') || /[\r\n]/.test(nextPath)) {
    return '/dashboard';
  }
  const pathnameOnly = nextPath.split('?')[0]?.split('#')[0] ?? '';
  const isAllowed = ALLOWED_REDIRECT_PREFIXES.some(
    (prefix) => pathnameOnly === prefix || pathnameOnly.startsWith(`${prefix}/`)
  );
  return isAllowed ? nextPath : '/dashboard';
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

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
        window.location.assign(getSafeRedirectPath(nextPath));
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach authentication server';
        setServerError(msg);
        toast.error(msg);
      }
    });
  };

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Sign in to MessMate</CardTitle>
        <CardDescription>
          Access your house meals, bazar ledger, and monthly settlements.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-0.5">
                <p className="font-semibold">Sign-in failed</p>
                <p>{serverError}</p>
              </div>
            </div>
          )}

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
            <Input
              id="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <Spinner className="h-4 w-4"/>
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign In
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-center border-t border-border pt-4 text-sm text-muted-foreground">
        Don&apos;t have an account?{' '}
        <Link
          href="/register"
          className="ml-1 font-medium text-primary hover:underline"
        >
          Create account
        </Link>
      </CardFooter>
    </Card>
  );
}
