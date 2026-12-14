"use client";
import * as React from "react";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { requestPasswordReset } from "@/lib/actions/auth";

export function ForgotForm() {
  const [sent, setSent] = React.useState(false);
  if (sent) {
    return (
      <Alert tone="success" className="mt-8" title="Check your inbox">
        If an account exists for that email, you will receive a link to choose a new password.
      </Alert>
    );
  }
  return (
    <ActionForm action={requestPasswordReset} className="mt-8 space-y-4" onSuccess={() => setSent(true)}>
      <FormField name="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </FormField>
      <SubmitButton className="w-full" size="lg">Send reset link</SubmitButton>
    </ActionForm>
  );
}
