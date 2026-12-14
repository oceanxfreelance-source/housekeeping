"use client";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input } from "@/components/ui/input";
import { updatePassword } from "@/lib/actions/auth";

export function ResetForm() {
  return (
    <ActionForm action={updatePassword} className="mt-8 space-y-4">
      <FormField name="password" label="New password">
        <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
      </FormField>
      <FormField name="confirm" label="Confirm new password">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </FormField>
      <SubmitButton className="w-full" size="lg">Update password</SubmitButton>
    </ActionForm>
  );
}
