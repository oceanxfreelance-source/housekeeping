"use client";
import { FormField } from "@/components/ui/action-form";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import type { Guest } from "@/lib/types";

export function GuestFields({ guest, compact }: { guest?: Guest; compact?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField name="full_name" label="Full name" required className="sm:col-span-2">
        <Input id="full_name" name="full_name" defaultValue={guest?.full_name} autoComplete="off" required />
      </FormField>
      <FormField name="phone" label="Phone number" required>
        <Input id="phone" name="phone" type="tel" defaultValue={guest?.phone} placeholder="+960 …" required />
      </FormField>
      <FormField name="email" label="Email">
        <Input id="email" name="email" type="email" defaultValue={guest?.email ?? ""} />
      </FormField>
      <FormField name="country" label="Country" className={compact ? "sm:col-span-2" : undefined}>
        <Input id="country" name="country" defaultValue={guest?.country ?? ""} list="countries" />
      </FormField>
      <Checkbox name="vip" defaultChecked={guest?.vip} label="VIP guest" description="Highlighted with a gold VIP tag on rooms, stays and the staff app" className="sm:col-span-2" />
      {!compact && (
        <FormField name="notes" label="Additional notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={guest?.notes ?? ""} rows={3} placeholder="Preferences, allergies, special requests…" />
        </FormField>
      )}
      <datalist id="countries">
        {["Maldives", "India", "Sri Lanka", "China", "Russia", "United Kingdom", "Germany", "Italy", "France", "United States", "Japan", "Australia", "United Arab Emirates", "Saudi Arabia", "Bangladesh", "Pakistan", "Singapore", "Malaysia"].map((c) => <option key={c} value={c} />)}
      </datalist>
    </div>
  );
}
