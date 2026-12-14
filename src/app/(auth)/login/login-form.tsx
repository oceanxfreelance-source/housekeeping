"use client";
import Link from "next/link";
import { ActionForm, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input } from "@/components/ui/input";
import { signIn } from "@/lib/actions/auth";

export function LoginForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signIn} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormField name="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </FormField>
      <FormField name="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </FormField>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-ocean-700 hover:underline">Forgot password?</Link>
      </div>
      <SubmitButton className="w-full" size="lg">Sign in</SubmitButton>
    </ActionForm>
  );
}
