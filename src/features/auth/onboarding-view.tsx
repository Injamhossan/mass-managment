'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, KeyRound, Loader2, LogOut, UtensilsCrossed } from 'lucide-react';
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
  const [isPending, startTransition] = useTransition();

  // Create house state
  const [houseName, setHouseName] = useState('');
  const [address, setAddress] = useState('');
  const [currencyCode, setCurrencyCode] = useState('MYR');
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
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">MessMate</h1>
              <p className="text-xs text-muted-foreground">{userEmail}</p>
            </div>
          </div>
          <form action={logoutAction}>
            <Button variant="ghost" size="sm" type="submit">
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </form>
        </div>

        <Tabs defaultValue="create" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="create">
              <Building2 className="h-4 w-4" />
              Create New House (Admin)
            </TabsTrigger>
            <TabsTrigger value="join">
              <KeyRound className="h-4 w-4" />
              Join Existing House
            </TabsTrigger>
          </TabsList>

          <TabsContent value="create">
            <Card>
              <CardHeader>
                <CardTitle>Set Up Your Bachelor House</CardTitle>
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
                      placeholder="e.g. Sunway Bachelor Mess Block B"
                      value={houseName}
                      onChange={(e) => setHouseName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="address">Address (Optional)</Label>
                    <Input
                      id="address"
                      placeholder="e.g. Unit 12-04, Bandar Sunway"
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

                  <Button type="submit" className="w-full" disabled={isPending}>
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create House & Enter Dashboard
                  </Button>
                </CardContent>
              </form>
            </Card>
          </TabsContent>

          <TabsContent value="join">
            <Card>
              <CardHeader>
                <CardTitle>Join Your Roommates&apos; House</CardTitle>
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

                  <Button type="submit" className="w-full" disabled={isPending}>
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Join House
                  </Button>
                </CardContent>
              </form>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
