'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Megaphone, Save, SlidersHorizontal, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { updatePlatformSettingsAction } from '@/actions/platform-admin.actions';
import type { AnnouncementTone, PlatformPlanSlug } from '@/types/database.types';
import type { EffectivePlatformSettings } from '@/types/platform.types';
import { PlatformAnnouncementBar } from '@/components/shared/platform-announcement-bar';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Spinner } from '@/components/ui/spinner';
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

export function SiteControlsPanel({
  settings,
}: {
  settings: EffectivePlatformSettings;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [siteName, setSiteName] = useState(settings.siteName);
  const [maintenanceMode, setMaintenanceMode] = useState(settings.maintenanceMode);
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    settings.maintenanceMessage
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    settings.announcementEnabled
  );
  const [announcementText, setAnnouncementText] = useState(settings.announcementText);
  const [announcementTone, setAnnouncementTone] = useState<AnnouncementTone>(
    settings.announcementTone
  );
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(
    settings.allowNewRegistrations
  );
  const [allowHouseCreation, setAllowHouseCreation] = useState(
    settings.allowHouseCreation
  );
  const [allowHouseJoins, setAllowHouseJoins] = useState(settings.allowHouseJoins);
  const [allowReceiptUploads, setAllowReceiptUploads] = useState(
    settings.allowReceiptUploads
  );
  const [allowExports, setAllowExports] = useState(settings.allowExports);
  const [defaultHousePlan, setDefaultHousePlan] = useState<PlatformPlanSlug>(
    settings.defaultHousePlan
  );
  const [defaultMaxMembersFree, setDefaultMaxMembersFree] = useState(
    String(settings.defaultMaxMembersFree)
  );
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);
  const [supportPhone, setSupportPhone] = useState(settings.supportPhone);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMax = Number(defaultMaxMembersFree);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      toast.error('Free tier default max members must be between 1 and 500.');
      return;
    }

    startTransition(async () => {
      const res = await updatePlatformSettingsAction({
        siteName,
        maintenanceMode,
        maintenanceMessage,
        announcementEnabled,
        announcementText,
        announcementTone,
        allowNewRegistrations,
        allowHouseCreation,
        allowHouseJoins,
        allowReceiptUploads,
        allowExports,
        defaultHousePlan,
        defaultMaxMembersFree: parsedMax,
        supportEmail,
        supportPhone,
      });

      if (!res.success) {
        toast.error(res.error ?? 'Failed to save website controls');
        return;
      }
      toast.success(res.message ?? 'Website controls saved');
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* 1. Emergency Maintenance & Live Announcement */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Maintenance Mode</CardTitle>
              <Wrench className="h-4 w-4 text-muted-foreground" />
            </div>
            <CardDescription>
              Pause access for regular users during upgrades. Super Admins always bypass
              maintenance mode.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/60 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">Enable Maintenance Mode</p>
                <p className="text-xs text-muted-foreground">
                  Blocks normal user dashboard access and new registrations
                </p>
              </div>
              <Switch
                checked={maintenanceMode}
                onCheckedChange={setMaintenanceMode}
                aria-label="Toggle maintenance mode"
              />
            </div>

            {maintenanceMode && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/[0.1] px-4 py-3 text-xs text-amber-900 dark:bg-amber-400/[0.12] dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Maintenance mode will take effect immediately after clicking{' '}
                  <strong>Save Website Controls</strong>. Your Super Admin account will
                  remain unlocked.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="maintenanceMessage">Maintenance Message</Label>
              <Textarea
                id="maintenanceMessage"
                rows={3}
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Scheduled maintenance details shown to users..."
              />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Global Announcement Banner</CardTitle>
              <Megaphone className="h-4 w-4 text-muted-foreground" />
            </div>
            <CardDescription>
              Broadcast a live strip across the landing page and every house dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/60 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">Show Live Announcement</p>
                <p className="text-xs text-muted-foreground">
                  Appears at the top of public and workspace screens
                </p>
              </div>
              <Switch
                checked={announcementEnabled}
                onCheckedChange={setAnnouncementEnabled}
                aria-label="Toggle announcement banner"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="announcementText">Banner Message</Label>
                <Input
                  id="announcementText"
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="e.g. New A-Z PDF member receipts & bKash slips are live!"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tone</Label>
                <Select
                  value={announcementTone}
                  onValueChange={(v) => setAnnouncementTone(v as AnnouncementTone)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info (Blue)</SelectItem>
                    <SelectItem value="positive">Positive (Green)</SelectItem>
                    <SelectItem value="warning">Notice (Amber)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {announcementEnabled && announcementText.trim() && (
              <div className="overflow-hidden rounded-2xl border border-border/60">
                <PlatformAnnouncementBar
                  enabled
                  text={announcementText}
                  tone={announcementTone}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 2. Global User Function Switches (macOS System Settings Grouped List) */}
      <Card className="rounded-3xl">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Global User Function Controls</CardTitle>
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          </div>
          <CardDescription>
            Turn core user features on or off across the entire website instantly. Per-user
            and per-house overrides can still fine-tune individual access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border/60">
            {[
              {
                label: 'New User Registrations (/register)',
                desc: 'Allow new people to create MessMate accounts.',
                checked: allowNewRegistrations,
                onChange: setAllowNewRegistrations,
              },
              {
                label: 'Create New Bachelor Houses (/onboarding)',
                desc: 'Allow signed-in users to spin up a new house workspace as Admin.',
                checked: allowHouseCreation,
                onChange: setAllowHouseCreation,
              },
              {
                label: 'Join Existing Houses via Invite Code',
                desc: 'Allow roommates to link into a house using an Admin invite code.',
                checked: allowHouseJoins,
                onChange: setAllowHouseJoins,
              },
              {
                label: 'Receipt Image & PDF Uploads',
                desc: 'Allow uploading bazar slips and bKash/Nagad screenshots to private storage.',
                checked: allowReceiptUploads,
                onChange: setAllowReceiptUploads,
              },
              {
                label: 'Report Exports (CSV & API Statements)',
                desc: 'Allow downloading monthly financial reports and A–Z member CSVs.',
                checked: allowExports,
                onChange: setAllowExports,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
                <Switch
                  checked={item.checked}
                  onCheckedChange={item.onChange}
                  aria-label={item.label}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3. Brand Defaults & Support Contact */}
      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle>Brand Defaults &amp; Support Contact</CardTitle>
          <CardDescription>
            Default quotas and support details shown on system notices and new houses.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="siteName">Website Name</Label>
            <Input
              id="siteName"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Default Plan for New Houses</Label>
            <Select
              value={defaultHousePlan}
              onValueChange={(v) => setDefaultHousePlan(v as PlatformPlanSlug)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="free">Starter Free</SelectItem>
                <SelectItem value="pro">Pro Mess</SelectItem>
                <SelectItem value="hostel">Hostel / Multi-Mess</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="defaultMaxMembersFree">Free Plan Default Max Members</Label>
            <Input
              id="defaultMaxMembersFree"
              type="number"
              min={1}
              max={500}
              value={defaultMaxMembersFree}
              onChange={(e) => setDefaultMaxMembersFree(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supportEmail">Support Email</Label>
            <Input
              id="supportEmail"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supportPhone">Support Phone (Bangladesh)</Label>
            <Input
              id="supportPhone"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              placeholder="+880 1700-000000"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={isPending} className="px-7">
          {isPending ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          Save Website Controls
        </Button>
      </div>
    </form>
  );
}
