"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { formObject, zodErrors } from "@/lib/actions/helpers";
import { passwordSchema, timezoneSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const safeNext = (n: string | undefined) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard");

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      email: z.email("Enter a valid email"),
      password: z.string().min(1, "Enter your password"),
      next: z.string().optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    if (error.message.toLowerCase().includes("confirm")) return { error: "Please confirm your email address first. Check your inbox." };
    return { error: "Incorrect email or password." };
  }
  return { ok: true, message: "Welcome back", redirectTo: safeNext(parsed.data.next) };
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, "Enter your full name").max(120),
      company_name: z.string().trim().max(120).optional(),
      email: z.email("Enter a valid email"),
      password: z.string().min(8, "Use at least 8 characters").max(72),
      timezone: timezoneSchema.catch("Indian/Maldives"),
      terms: z.literal("on", { error: "Please accept the terms to continue" }),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { email, password, full_name, company_name, timezone } = parsed.data;
  const supabase = await createClient();

  // When the server holds the service-role key, create the account already
  // confirmed and sign straight in (no confirmation email needed).
  const admin = createAdminClient();
  if (admin) {
    const { error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, company_name: company_name || null, timezone },
    });
    if (createErr) {
      const msg = createErr.message.toLowerCase();
      if (msg.includes("registered") || msg.includes("exists")) return { error: "An account with this email already exists. Try signing in." };
      return { error: createErr.message };
    }
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signInErr) return { ok: true, message: "Account created — please sign in", redirectTo: "/login" };
    return { ok: true, message: "Account created — welcome to OceanX Housekeeping", redirectTo: "/dashboard?welcome=1" };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/dashboard`,
      data: { full_name, company_name: company_name || null, timezone },
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes("registered")) return { error: "An account with this email already exists. Try signing in." };
    return { error: error.message };
  }
  if (data.session) return { ok: true, message: "Account created — welcome to OceanX Housekeeping", redirectTo: "/dashboard?welcome=1" };
  return { ok: true, message: "Check your email to confirm your account", redirectTo: "/login?confirm=1" };
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ email: z.email("Enter a valid email") }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.siteUrl}/auth/callback?next=/reset-password`,
  });
  if (error && !error.message.toLowerCase().includes("not found")) {
    console.error("reset password", error.message);
    if (error.status === 429) return { error: "Too many requests. Please wait a minute and try again." };
  }
  // Always respond the same way so accounts cannot be enumerated.
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = passwordSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message.includes("different") ? "Choose a password different from your current one." : error.message };
  return { ok: true, message: "Password updated", redirectTo: "/dashboard" };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
