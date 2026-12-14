"use client";
import * as React from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input } from "@/components/ui/input";
import { signUp } from "@/lib/actions/auth";

export function RegisterForm() {
  const [tz, setTz] = React.useState("Indian/Maldives");
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read browser timezone after hydration
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "Indian/Maldives");
  }, []);
  return (
    <ActionForm action={signUp} className="mt-8 space-y-4">
      <input type="hidden" name="timezone" value={tz} />
      <FormField name="full_name" label="Full name" required>
        <Input id="full_name" name="full_name" autoComplete="name" required autoFocus />
      </FormField>
      <FormField name="company_name" label="Business name" hint="Optional — shown on your reports">
        <Input id="company_name" name="company_name" autoComplete="organization" />
      </FormField>
      <FormField name="email" label="Email" required>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </FormField>
      <FormField name="password" label="Password" required hint="At least 8 characters">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </FormField>
      <FormField name="terms" label="Terms">
        <label className="flex items-start gap-2.5 text-sm text-navy-600">
          <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-ocean-600" />
          <span>I agree to the OceanX Housekeeping <a href="/terms" target="_blank" className="font-medium text-ocean-700 underline-offset-2 hover:underline">terms of service</a> and <a href="/privacy" target="_blank" className="font-medium text-ocean-700 underline-offset-2 hover:underline">privacy policy</a>.</span>
        </label>
      </FormField>
      <SubmitButton className="w-full" size="lg">Create account</SubmitButton>
    </ActionForm>
  );
}
