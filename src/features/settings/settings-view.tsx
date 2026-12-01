'use client';

import { Spinner } from '@/components/ui/spinner';
import { Fragment, useMemo, useState, useTransition } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Moon,
  Plus,
  Shield,
  Sun,
  Tags,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AuditLogRow,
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
import { formatDisplayDateTime } from '@/lib/date';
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
  auditLogs: AuditLogRow[];
}

export function SettingsView({
  ctx,
  selectedPeriod,
  categories,
  auditLogs,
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

  // Audit log filter & expand
  const [entityFilter, setEntityFilter] = useState('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    if (entityFilter === 'all') return auditLogs;
    return auditLogs.filter((l) => l.entity_type === entityFilter);
  }, [auditLogs, entityFilter]);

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
        title="Settings & Audit Logs"
        description="Configure house accounting preferences, expense categories, personal profile, theme, and inspect immutable change history."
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
          {ctx.isAdmin && (
            <TabsTrigger value="audit">
              <Shield className="h-4 w-4" />
              Audit Logs ({auditLogs.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="profile">
            <User className="h-4 w-4" />
            Profile & Theme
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

        {/* 3. Admin-Only Audit Logs */}
        {ctx.isAdmin && (
          <TabsContent value="audit">
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Financial & Administrative Audit Logs</CardTitle>
                  <CardDescription>
                    Every create, edit, delete, approval, close, and reopen action is
                    automatically captured at the PostgreSQL database level.
                  </CardDescription>
                </div>
                <Select value={entityFilter} onValueChange={setEntityFilter}>
                  <SelectTrigger className="w-[170px]">
                    <SelectValue placeholder="Filter entity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Events</SelectItem>
                    <SelectItem value="expense">Expenses</SelectItem>
                    <SelectItem value="collection">Collections</SelectItem>
                    <SelectItem value="meal_entry">Meals</SelectItem>
                    <SelectItem value="period">Monthly Periods</SelectItem>
                    <SelectItem value="settlement">Settlements</SelectItem>
                    <SelectItem value="member">Members</SelectItem>
                    <SelectItem value="house">House Settings</SelectItem>
                  </SelectContent>
                </Select>
              </CardHeader>
              <CardContent className="p-0">
                {/* Mobile Audit Log Cards */}
                <div className="divide-y divide-border md:hidden">
                  {filteredLogs.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      No audit records found.
                    </p>
                  ) : (
                    filteredLogs.map((log) => {
                      const expanded = expandedLogId === log.id;
                      return (
                        <div key={log.id} className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {log.actor_name || 'System'}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatDisplayDateTime(log.created_at)}
                              </p>
                            </div>
                            <Badge
                              variant={
                                log.action.includes('delete') ||
                                log.action === 'reject'
                                  ? 'negative'
                                  : log.action === 'approve' ||
                                      log.action.includes('create')
                                    ? 'positive'
                                    : 'secondary'
                              }
                            >
                              {log.action}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-muted-foreground">
                              {log.entity_type}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => setExpandedLogId(expanded ? null : log.id)}
                            >
                              {expanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              Diff
                            </Button>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {log.reason || 'Automatic database change record'}
                          </p>
                          {expanded && (
                            <div className="space-y-2 pt-2">
                              <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[10px] text-slate-200">
                                {`OLD: ${log.old_data ? JSON.stringify(log.old_data, null, 2) : 'null'}`}
                              </pre>
                              <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[10px] text-slate-200">
                                {`NEW: ${log.new_data ? JSON.stringify(log.new_data, null, 2) : 'null'}`}
                              </pre>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Tablet & Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Entity</TableHead>
                      <TableHead>Reason / Details</TableHead>
                      <TableHead className="text-right">Diff</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-10 text-center text-muted-foreground"
                        >
                          No audit records found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredLogs.map((log) => {
                        const expanded = expandedLogId === log.id;
                        return (
                          <Fragment key={log.id}>
                            <TableRow>
                              <TableCell className="text-xs whitespace-nowrap">
                                {formatDisplayDateTime(log.created_at)}
                              </TableCell>
                              <TableCell className="text-sm font-medium">
                                {log.actor_name || 'System'}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    log.action.includes('delete') ||
                                    log.action === 'reject'
                                      ? 'negative'
                                      : log.action === 'approve' ||
                                          log.action.includes('create')
                                        ? 'positive'
                                        : 'secondary'
                                  }
                                >
                                  {log.action}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs font-mono">
                                {log.entity_type}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[260px] truncate">
                                {log.reason || 'Automatic database change record'}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setExpandedLogId(expanded ? null : log.id)
                                  }
                                >
                                  {expanded ? (
                                    <ChevronUp className="h-4 w-4" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" />
                                  )}
                                  JSON
                                </Button>
                              </TableCell>
                            </TableRow>
                            {expanded && (
                              <TableRow key={`${log.id}-diff`}>
                                <TableCell colSpan={6} className="bg-secondary/30 p-4">
                                  <div className="grid gap-3 md:grid-cols-2">
                                    <div>
                                      <p className="mb-1 text-xs font-semibold text-muted-foreground">
                                        Previous State
                                      </p>
                                      <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                                        {log.old_data
                                          ? JSON.stringify(log.old_data, null, 2)
                                          : 'null (new record)'}
                                      </pre>
                                    </div>
                                    <div>
                                      <p className="mb-1 text-xs font-semibold text-muted-foreground">
                                        New State
                                      </p>
                                      <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                                        {log.new_data
                                          ? JSON.stringify(log.new_data, null, 2)
                                          : 'null (deleted)'}
                                      </pre>
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 4. Profile, Appearance & Security */}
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
