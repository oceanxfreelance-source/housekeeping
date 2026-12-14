"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { ActionButton } from "@/components/ui/action-button";
import { changePassword, signOutEverywhere, updateEmail, updateNotificationPrefs, updatePreferences, updateProfile } from "@/lib/actions/settings";
import { TIMEZONES } from "@/lib/constants";
import type { Profile } from "@/lib/types";
import { LogOut } from "lucide-react";

export function ProfileForm({ profile }: { profile: Profile }) {
  const tzs = TIMEZONES.includes(profile.timezone) ? TIMEZONES : [profile.timezone, ...TIMEZONES];
  return (
    <ActionForm action={updateProfile}>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="full_name" label="Full name" required><Input id="full_name" name="full_name" defaultValue={profile.full_name} /></FormField>
        <FormField name="phone" label="Phone"><Input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} /></FormField>
        <FormField name="company_name" label="Business name" hint="Shown on exported reports"><Input id="company_name" name="company_name" defaultValue={profile.company_name ?? ""} /></FormField>
        <FormField name="timezone" label="Personal timezone" hint="Used when no property is selected">
          <Select id="timezone" name="timezone" defaultValue={profile.timezone}>{tzs.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
        </FormField>
      </div>
      <FormActions><SubmitButton>Save profile</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function EmailForm({ email }: { email: string }) {
  return (
    <ActionForm action={updateEmail}>
      <FormField name="email" label="Email address" hint="We'll send confirmation links to both the old and new address.">
        <Input id="email" name="email" type="email" defaultValue={email} />
      </FormField>
      <FormActions><SubmitButton>Change email</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function PreferencesForm({ profile, properties }: { profile: Profile; properties: { id: string; name: string; auto_create_cleaning_task: boolean; timezone: string }[] }) {
  return (
    <ActionForm action={updatePreferences}>
      <FormField name="default_property_id" label="Default property" hint="Used for the default timezone and pre-selected in forms">
        <Select id="default_property_id" name="default_property_id" defaultValue={profile.default_property_id ?? ""}>
          <option value="">First property (alphabetical)</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </FormField>
      <div className="mt-6">
        <p className="mb-2 text-sm font-medium text-navy-800">Automatic cleaning task on check-out</p>
        <div className="divide-y divide-navy-50 rounded-xl ring-1 ring-navy-100">
          {properties.map((p) => (
            <div key={p.id} className="px-3 py-2">
              <Checkbox name={`auto_${p.id}`} defaultChecked={p.auto_create_cleaning_task} label={p.name} description={`Timezone: ${p.timezone}`} />
            </div>
          ))}
          {properties.length === 0 && <p className="px-3 py-3 text-sm text-navy-400">No properties yet.</p>}
        </div>
      </div>
      <FormActions><SubmitButton>Save preferences</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function NotificationPrefsForm({ profile }: { profile: Profile }) {
  const items = [
    { name: "notify_arrivals", label: "Upcoming arrivals", description: "Guests arriving soon" },
    { name: "notify_departures", label: "Upcoming departures", description: "Guests due to check out, including overdue departures" },
    { name: "notify_cleaning_required", label: "Rooms requiring cleaning", description: "When a guest checks out" },
    { name: "notify_pending_tasks", label: "Pending cleaning tasks", description: "One daily summary per property" },
    { name: "notify_overdue_tasks", label: "Overdue cleaning", description: "Tasks not started on their date, or running over 4 hours" },
    { name: "notify_cleaning_completed", label: "Cleaning completed", description: "When a room has been cleaned" },
    { name: "notify_service_requests", label: "Guest & staff requests", description: "When a guest scans a room QR code, or staff report an issue" },
  ] as const;
  return (
    <ActionForm action={updateNotificationPrefs}>
      <div className="space-y-2">
        {items.map((i) => <Checkbox key={i.name} name={i.name} defaultChecked={profile[i.name]} label={i.label} description={i.description} />)}
      </div>
      <FormField name="notification_lead_days" label="Remind me about arrivals and departures" className="mt-6 max-w-xs">
        <Select id="notification_lead_days" name="notification_lead_days" defaultValue={String(profile.notification_lead_days)}>
          <option value="0">On the day only</option>
          <option value="1">1 day ahead</option>
          <option value="2">2 days ahead</option>
          <option value="3">3 days ahead</option>
          <option value="7">1 week ahead</option>
        </Select>
      </FormField>
      <FormActions><SubmitButton>Save preferences</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePassword} resetOnSuccess>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="current" label="Current password" className="sm:col-span-2"><Input id="current" name="current" type="password" autoComplete="current-password" /></FormField>
        <FormField name="password" label="New password" hint="At least 8 characters"><Input id="password" name="password" type="password" autoComplete="new-password" /></FormField>
        <FormField name="confirm" label="Confirm new password"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" /></FormField>
      </div>
      <FormActions><SubmitButton>Change password</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function SignOutEverywhere() {
  return (
    <ActionButton variant="outline-danger" action={signOutEverywhere} confirm={{ title: "Sign out of all devices?", description: "You will need to sign in again on every device, including this one.", confirmLabel: "Sign out everywhere", danger: true }}>
      <LogOut /> Sign out of all devices
    </ActionButton>
  );
}
