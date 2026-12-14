"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { passwordSchema, paymentSchema, profileSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const noSub = { requireSubscription: false };

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = profileSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase, userId }) => {
    const { error } = await supabase.from("profiles").update(parsed.data).eq("id", userId);
    if (error) return { error: dbError(error) };
    revalidatePath("/", "layout");
    return { ok: true, message: "Profile saved" };
  }, noSub);
}

export async function updateEmail(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ email: z.email("Enter a valid email") }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.auth.updateUser({ email: parsed.data.email }, { emailRedirectTo: `${env.siteUrl}/auth/callback?next=/settings/account` });
    if (error) return { error: error.message };
    return { ok: true, message: "Check both inboxes to confirm the change of email address." };
  }, noSub);
}

export async function updatePreferences(_: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const parsed = z.object({ default_property_id: z.string().optional() }).safeParse(raw);
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase, userId }) => {
    const def = parsed.data.default_property_id || null;
    const { error } = await supabase.from("profiles").update({ default_property_id: def }).eq("id", userId);
    if (error) return { error: dbError(error) };
    // Per-property toggles: auto_<id>
    const { data: props } = await supabase.from("properties").select("id,auto_create_cleaning_task");
    for (const p of props ?? []) {
      const want = raw[`auto_${p.id}`] === "on";
      if (want !== p.auto_create_cleaning_task) {
        const { error: e } = await supabase.from("properties").update({ auto_create_cleaning_task: want }).eq("id", p.id);
        if (e) return { error: dbError(e) };
      }
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Preferences saved" };
  }, noSub);
}

export async function updateNotificationPrefs(_: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const lead = z.coerce.number().int().min(0).max(7).safeParse(raw.notification_lead_days);
  if (!lead.success) return { error: "Choose how many days ahead", fieldErrors: { notification_lead_days: ["Choose 0–7 days"] } };
  const keys = ["notify_arrivals", "notify_departures", "notify_cleaning_required", "notify_pending_tasks", "notify_overdue_tasks", "notify_cleaning_completed", "notify_service_requests"] as const;
  const update = Object.fromEntries(keys.map((k) => [k, raw[k] === "on"]));
  return withUser(async ({ supabase, userId }) => {
    const { error } = await supabase.from("profiles").update({ ...update, notification_lead_days: lead.data }).eq("id", userId);
    if (error) return { error: dbError(error) };
    return { ok: true, message: "Notification preferences saved" };
  }, noSub);
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const parsed = passwordSchema.safeParse(raw);
  if (!parsed.success) return zodErrors(parsed.error);
  if (!raw.current) return { error: "Enter your current password", fieldErrors: { current: ["Enter your current password"] } };
  return withUser(async ({ supabase }) => {
    const { data } = await supabase.auth.getUser();
    const email = data.user?.email;
    if (!email) return { error: "Session expired" };
    const verify = await supabase.auth.signInWithPassword({ email, password: raw.current });
    if (verify.error) return { error: "Current password is incorrect", fieldErrors: { current: ["Current password is incorrect"] } };
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) return { error: error.message };
    return { ok: true, message: "Password changed" };
  }, noSub);
}

export async function signOutEverywhere(): Promise<ActionState> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  return { ok: true, message: "Signed out of all devices", redirectTo: "/login" };
}

const MAX_RECEIPT = 5 * 1024 * 1024;
const RECEIPT_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export async function submitPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = paymentSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const file = fd.get("receipt");
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.size > MAX_RECEIPT) return { error: "Receipt must be 5 MB or smaller", fieldErrors: { receipt: ["Max 5 MB"] } };
    if (!RECEIPT_TYPES.includes(file.type)) return { error: "Upload a PNG, JPG, WEBP or PDF", fieldErrors: { receipt: ["Unsupported file type"] } };
  }
  return withUser(async ({ supabase, userId }) => {
    const { count } = await supabase.from("payment_submissions").select("id", { count: "exact", head: true }).eq("status", "submitted");
    if ((count ?? 0) >= 3) return { error: "You already have payments awaiting verification. OceanX will review them shortly." };
    const { data: settings } = await supabase.from("app_settings").select("monthly_price,annual_price").single();
    const amount = parsed.data.billing_cycle === "annual" ? settings?.annual_price : settings?.monthly_price;
    let receipt_path: string | null = null;
    if (file && typeof file !== "string" && file.size > 0) {
      const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" }[file.type];
      receipt_path = `${userId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from("payment-receipts").upload(receipt_path, file, { contentType: file.type, upsert: false });
      if (upErr) return { error: `Receipt upload failed: ${upErr.message}` };
    }
    const { error } = await supabase.from("payment_submissions").insert({ ...parsed.data, amount: Number(amount ?? 0), receipt_path });
    if (error) return { error: dbError(error) };
    revalidatePath("/settings/subscription");
    return { ok: true, message: "Payment submitted. OceanX will verify it and activate your subscription." };
  }, noSub);
}
