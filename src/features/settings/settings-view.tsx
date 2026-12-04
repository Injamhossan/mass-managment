'use client';

import { Spinner } from '@/components/ui/spinner';
import { useState, useTransition } from 'react';
import {
  Building2,
  Moon,
  Plus,
  Sun,
  Tags,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AuthHouseContext,
  MonthlyPeriodRow,
} from '@/types/member.types';
import type { ExpenseCategoryRow } from '@/types/expense.types';
import type { SharedExpensePolicy } from '@/types/database.types';
import {
  createCustomCategoryAction,
  deleteCustomCategoryAction,
  toggleCategoryMealRelatedAction,
  updateHouseSettingsAction,
} from '@/actions/house.actions';
import {
  changePasswordAction,
  updateProfileAction,
} from '@/actions/auth.actions';
import { CURRENCIES, SHARED_EXPENSE_POLICIES } from '@/lib/utils';
import { useTheme } from '@/providers/theme-provider';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface SettingsViewProps {
  ctx: AuthHouseContext;
  selectedPeriod: MonthlyPeriodRow;
  categories: ExpenseCategoryRow[];
}

export function SettingsView({
  ctx,
  selectedPeriod,
  categories,
}: SettingsViewProps) {
  const [isPending, startTransition] = useTransition();
  const { theme, setTheme } = useTheme();

  // House settings state
  const [houseName, setHouseName] = useState(ctx.house.name);
  const [houseAddress, setHouseAddress] = useState(ctx.house.address ?? '');
  const [currencyCode, setCurrencyCode] = useState(ctx.house.currency_code);
  const [policy, setPolicy] = useState<SharedExpensePolicy>(
    ctx.house.shared_expense_policy
  );

  // Custom category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatMeal, setNewCatMeal] = useState(true);
  const [newCatColor, setNewCatColor] = useState('#2563eb');

  // Profile & password state
  const [fullName, setFullName] = useState(ctx.profile.full_name);
  const [phone, setPhone] = useState(ctx.profile.phone ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSaveHouse = (e: React.FormEvent) => {
    e.preventDefault();
    const cur = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];
    startTransition(async () => {
      const res = await updateHouseSettingsAction(
        {
          name: houseName,
          address: houseAddress,
          currencyCode: cur.code,
          currencySymbol: cur.symbol,
          sharedExpensePolicy: policy,
        },
        selectedPeriod.status === 'open' ? selectedPeriod.id : undefined
      );
      if (!res.success) toast.error(res.error ?? 'Update failed');
      else toast.success(res.message ?? 'House settings saved');
    });
  };

  const handleToggleCategory = (cat: ExpenseCategoryRow, checked: boolean) => {
    startTransition(async () => {
      const res = await toggleCategoryMealRelatedAction(cat.id, checked);
      if (!res.success) toast.error(res.error ?? 'Update failed');
      else toast.success(`${cat.name} updated`);
    });
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCustomCategoryAction({
        name: newCatName,
        isMealRelated: newCatMeal,
        color: newCatColor,
      });
      if (!res.success) toast.error(res.error ?? 'Could not add category');
      else {
        toast.success(res.message ?? 'Category added');
        setNewCatName('');
      }
    });
  };

  const handleDeleteCategory = (catId: string) => {
    startTransition(async () => {
      const res = await deleteCustomCategoryAction(catId);
      if (!res.success) toast.error(res.error ?? 'Cannot delete category');
      else toast.success('Category deleted');
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateProfileAction({ fullName, phone });
      if (!res.success) toast.error(res.error ?? 'Failed to update profile');
      else toast.success('Profile updated');
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await changePasswordAction({ newPassword, confirmPassword });
      if (!res.success) toast.error(res.error ?? 'Password update failed');
      else {
        toast.success('Password updated successfully');
        setNewPassword('');
        setConfirmPassword('');
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure house accounting preferences, expense categories, personal profile, appearance, and password."
      />

      <Tabs defaultValue={ctx.isAdmin ? 'house' : 'profile'}>
        <TabsList>
          <TabsTrigger value="house">
            <Building2 className="h-4 w-4" />
            House Settings
          </TabsTrigger>
          <TabsTrigger value="categories">
            <Tags className="h-4 w-4" />
            Expense Categories
          </TabsTrigger>
          <TabsTrigger value="profile">
            <User className="h-4 w-4" />
            Profile &amp; Theme
          </TabsTrigger>
        </TabsList>

        {/* 1. House Settings */}
        <TabsContent value="house">
          <Card>
            <CardHeader>
              <CardTitle>House Information & Accounting Policy</CardTitle>
              <CardDescription>
                {ctx.isAdmin
                  ? 'Changes to the shared expense policy automatically sync with the active open period.'
                  : 'Only the House Admin can change house accounting settings.'}
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSaveHouse}>
              <CardContent className="space-y-4 max-w-2xl">
                <div className="space-y-1.5">
                  <Label htmlFor="hName">House Name</Label>
                  <Input
                    id="hName"
                    disabled={!ctx.isAdmin}
                    value={houseName}
                    onChange={(e) => setHouseName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hAddr">Address</Label>
                  <Input
                    id="hAddr"
                    disabled={!ctx.isAdmin}
                    value={houseAddress}
                    onChange={(e) => setHouseAddress(e.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>House Currency</Label>
                    <Select
                      value={currencyCode}
                      onValueChange={setCurrencyCode}
                      disabled={!ctx.isAdmin}
                    >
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
                    <Label>Shared Utility Allocation Policy</Label>
                    <Select
                      value={policy}
                      onValueChange={(v) => setPolicy(v as SharedExpensePolicy)}
                      disabled={!ctx.isAdmin}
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

                {ctx.isAdmin && (
                  <Button type="submit" disabled={isPending}>
                    {isPending && <Spinner className="h-4 w-4"/>}
                    Save House Settings
                  </Button>
                )}
              </CardContent>
            </form>
          </Card>
        </TabsContent>

        {/* 2. Expense Categories */}
        <TabsContent value="categories" className="space-y-4">
          {ctx.isAdmin && (
            <Card>
              <CardHeader>
                <CardTitle>Add Custom Expense Category</CardTitle>
              </CardHeader>
              <form onSubmit={handleAddCategory}>
                <CardContent className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1.5 flex-1 min-w-[200px]">
                    <Label htmlFor="catName">Category Name</Label>
                    <Input
                      id="catName"
                      required
                      placeholder="e.g. Drinking Water Dispenser"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="catColor">Color</Label>
                    <Input
                      id="catColor"
                      type="color"
                      className="w-16 p-1"
                      value={newCatColor}
                      onChange={(e) => setNewCatColor(e.target.value)}
                    />
                  </div>
                  <div className="flex items-center gap-2 pb-2">
                    <Switch checked={newCatMeal} onCheckedChange={setNewCatMeal} />
                    <span className="text-xs font-medium">
                      {newCatMeal ? 'Meal-Eligible' : 'Shared Utility'}
                    </span>
                  </div>
                  <Button type="submit" disabled={isPending}>
                    <Plus className="h-4 w-4" /> Add Category
                  </Button>
                </CardContent>
              </form>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Configured Categories ({categories.length})</CardTitle>
              <CardDescription>
                Toggle whether each category defaults to Meal-Eligible (counted in meal
                rate) or Shared Utility (split separately).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Default Allocation</TableHead>
                    <TableHead className="text-right">Meal-Eligible</TableHead>
                    {ctx.isAdmin && <TableHead className="text-right">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((cat) => (
                    <TableRow key={cat.id}>
                      <TableCell className="font-medium flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                        {cat.is_system && (
                          <Badge variant="secondary" className="text-[10px]">
                            Default
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={cat.is_meal_related ? 'info' : 'outline'}>
                          {cat.is_meal_related ? 'Meal Rate' : 'Shared Split'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Switch
                          checked={cat.is_meal_related}
                          disabled={!ctx.isAdmin || isPending}
                          onCheckedChange={(checked) =>
                            handleToggleCategory(cat, checked)
                          }
                        />
                      </TableCell>
                      {ctx.isAdmin && (
                        <TableCell className="text-right">
                          {!cat.is_system && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isPending}
                              onClick={() => handleDeleteCategory(cat.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Profile, Appearance & Security */}
        <TabsContent value="profile" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Your Profile</CardTitle>
              <CardDescription>Update your name and phone number</CardDescription>
            </CardHeader>
            <form onSubmit={handleSaveProfile}>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input value={ctx.userEmail} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pName">Full Name</Label>
                  <Input
                    id="pName"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pPhone">Phone</Label>
                  <Input
                    id="pPhone"
                    type="tel"
                    placeholder="+880 1712-345678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={isPending}>
                  Save Profile
                </Button>
              </CardContent>
            </form>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Appearance</CardTitle>
                <CardDescription>
                  Light theme is default; switch to Dark mode anytime.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex gap-3">
                <Button
                  type="button"
                  variant={theme === 'light' ? 'default' : 'outline'}
                  onClick={() => setTheme('light')}
                >
                  <Sun className="h-4 w-4" /> Light Mode
                </Button>
                <Button
                  type="button"
                  variant={theme === 'dark' ? 'default' : 'outline'}
                  onClick={() => setTheme('dark')}
                >
                  <Moon className="h-4 w-4" /> Dark Mode
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>Update your MessMate login password</CardDescription>
              </CardHeader>
              <form onSubmit={handleChangePassword}>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="newPw">New Password</Label>
                    <Input
                      id="newPw"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confPw">Confirm New Password</Label>
                    <Input
                      id="confPw"
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={isPending}>
                    Update Password
                  </Button>
                </CardContent>
              </form>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
