'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, KeyRound, LogOut, Moon, Sun } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { useTheme } from '@/providers/theme-provider';
import { toast } from 'sonner';
import { createHouseAction, joinHouseAction } from '@/actions/house.actions';
import { logoutAction } from '@/actions/auth.actions';
import { CURRENCIES, SHARED_EXPENSE_POLICIES } from '@/lib/utils';
import type { SharedExpensePolicy } from '@/types/database.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function OnboardingView({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [isPending, startTransition] = useTransition();

  // Create house state
  const [houseName, setHouseName] = useState('');
  const [address, setAddress] = useState('');
  const [currencyCode, setCurrencyCode] = useState('BDT');
  const [policy, setPolicy] = useState<SharedExpensePolicy>('equal_active');

  // Join house state
  const [inviteCode, setInviteCode] = useState('');

  const selectedCurrency =
    CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];

  const handleCreateHouse = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createHouseAction({
        name: houseName,
        address,
        currencyCode: selectedCurrency.code,
        currencySymbol: selectedCurrency.symbol,
        sharedExpensePolicy: policy,
      });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to create house');
        return;
      }
      toast.success(res.message ?? 'House created!');
      router.push('/dashboard');
      router.refresh();
    });
  };

  const handleJoinHouse = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await joinHouseAction({ inviteCode });
      if (!res.success) {
        toast.error(res.error ?? 'Failed to join house');
        return;
      }
      toast.success(res.message ?? 'Joined house!');
      router.push('/dashboard');
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/50 material-bar">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 shrink-0 press">
            <BrandLogo size={26} />
            <span className="text-[15px] font-semibold tracking-[-0.015em]">
              Hishably
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs text-muted-foreground max-w-[200px] truncate">
              {userEmail}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </Button>
            <form action={logoutAction}>
              <Button variant="ghost" size="sm" type="submit">
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
        <div className="w-full max-w-xl space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em]">
              Welcome to Hishably
            </h1>
            <p className="text-sm text-muted-foreground">
              Start a new bachelor house as Admin, or join your roommates with an invite code.
            </p>
          </div>

          <Tabs defaultValue="create" className="w-full">
            <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 h-auto rounded-2xl p-1">
              <TabsTrigger value="create" className="rounded-xl py-2.5">
                <Building2 className="h-4 w-4" />
                Create New House (Admin)
              </TabsTrigger>
              <TabsTrigger value="join" className="rounded-xl py-2.5">
                <KeyRound className="h-4 w-4" />
                Join Existing House
              </TabsTrigger>
            </TabsList>

            <TabsContent value="create">
              <Card className="rounded-3xl border-border/60 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10">
                <CardHeader>
                  <CardTitle className="text-xl">Set Up Your Bachelor House</CardTitle>
                  <CardDescription>
                    You will become the primary House Admin. Default expense categories
                    and the current monthly accounting period are initialized automatically.
                  </CardDescription>
                </CardHeader>
                <form onSubmit={handleCreateHouse}>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="houseName">House Name</Label>
                      <Input
                        id="houseName"
                        required
                        placeholder="e.g. Uttara Sector 7 Bachelor Mess"
                        value={houseName}
                        onChange={(e) => setHouseName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="address">Address (Optional)</Label>
                      <Input
                        id="address"
                        placeholder="e.g. House 14, Road 5, Dhanmondi, Dhaka"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Currency</Label>
                        <Select value={currencyCode} onValueChange={setCurrencyCode}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CURRENCIES.map((c) => (
                              <SelectItem key={c.code} value={c.code}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label>Shared Utility Split Policy</Label>
                        <Select
                          value={policy}
                          onValueChange={(v) => setPolicy(v as SharedExpensePolicy)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SHARED_EXPENSE_POLICIES.map((p) => (
                              <SelectItem key={p.value} value={p.value}>
                                {p.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <Button type="submit" size="lg" className="w-full mt-1" disabled={isPending}>
                      {isPending && <Spinner className="h-4 w-4" />}
                      Create House &amp; Enter Dashboard
                    </Button>
                  </CardContent>
                </form>
              </Card>
            </TabsContent>

            <TabsContent value="join">
              <Card className="rounded-3xl border-border/60 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] dark:shadow-none dark:border-white/10">
                <CardHeader>
                  <CardTitle className="text-xl">Join Your Roommates&apos; House</CardTitle>
                  <CardDescription>
                    Enter the house invite code shared by your House Admin. If the admin
                    already added your email, your member profile will link automatically.
                  </CardDescription>
                </CardHeader>
                <form onSubmit={handleJoinHouse}>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="inviteCode">House Invite Code</Label>
                      <Input
                        id="inviteCode"
                        required
                        placeholder="MESS-8K2P9Q"
                        className="font-mono uppercase tracking-wider"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      />
                    </div>

                    <Button type="submit" size="lg" className="w-full mt-1" disabled={isPending}>
                      {isPending && <Spinner className="h-4 w-4" />}
                      Join House
                    </Button>
                  </CardContent>
                </form>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
