'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { AlertCircle, CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { registerSchema, type RegisterInput } from '@/lib/validations/auth.schema';
import { registerAction } from '@/actions/auth.actions';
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

export function RegisterForm({
  selectedPlanName,
  initialError = null,
}: {
  selectedPlanName?: string;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState(false);
  const [serverError, setServerError] = useState<string | null>(initialError);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: standardSchemaResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = (values: RegisterInput) => {
    setServerError(null);
    startTransition(async () => {
      const result = await registerAction(values);
      if (!result.success) {
        const msg = result.error ?? 'Registration failed';
        setServerError(msg);
        toast.error(msg);
        return;
      }

      if (result.data?.needsEmailConfirmation) {
        setAwaitingEmailConfirm(true);
        toast.success(result.message ?? 'Check your email to confirm your account');
      } else {
        toast.success('Account created! Set up or join your bachelor house.');
        router.push('/onboarding');
        router.refresh();
      }
    });
  };

  if (awaitingEmailConfirm) {
    return (
      <Card className="w-full max-w-[440px] rounded-3xl border-border/60 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10 text-center">
        <CardContent className="p-7 space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold tracking-[-0.02em]">
              Check your email
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              We sent a confirmation link to your email address. Once verified, sign in
              to create or join your house.
            </p>
          </div>
          <Button asChild size="lg" className="w-full">
            <Link href="/login">Go to Sign In</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-[460px] rounded-3xl border-border/60 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10">
      <CardHeader className="space-y-3 pb-4 text-center items-center">
        <BrandLogo size={46} className="shadow-xs" />
        <div className="space-y-1">
          <CardTitle className="text-2xl font-semibold tracking-[-0.024em]">
            Create your Hishably account
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm leading-relaxed">
            Register as a House Admin to create a house, or as a roommate to join with an
            invite code.
          </CardDescription>
        </div>
        {selectedPlanName && (
          <p className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            Selected plan: {selectedPlanName} · Change anytime
          </p>
        )}
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl bg-red-500/[0.09] px-3.5 py-3 text-xs text-red-700 dark:bg-red-500/[0.14] dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{serverError}</p>
            </div>
          )}

          <GoogleAuthButton
            mode="register"
            disabled={isPending}
            onError={(msg) => setServerError(msg)}
          />

          <div className="relative flex items-center py-0.5">
            <span className="w-full border-t border-border/70" />
            <span className="shrink-0 px-3 text-[11px] font-medium text-muted-foreground">
              or sign up with email
            </span>
            <span className="w-full border-t border-border/70" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full Name</Label>
            <Input
              id="fullName"
              placeholder="e.g. Arif Rahman"
              autoComplete="name"
              {...register('fullName')}
            />
            {errors.fullName && (
              <p className="text-xs text-destructive">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              placeholder="arif@example.com"
              autoComplete="email"
              {...register('email')}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone (Optional)</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+880 1712-345678"
              autoComplete="tel"
              {...register('phone')}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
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

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="pr-10"
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  aria-pressed={showConfirmPassword}
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-secondary hover:text-foreground active:scale-95 cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-destructive">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full mt-1" disabled={isPending}>
            {isPending ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Create Account
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-center border-t border-border/60 py-4 text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          href="/login"
          className="ml-1 font-medium text-primary hover:underline underline-offset-4"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
