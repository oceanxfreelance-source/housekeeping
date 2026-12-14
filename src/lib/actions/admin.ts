"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { dbError, formObject, zodErrors } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

/** Server-side role check; every RPC re-verifies the role in the database. */
async function adminClient() {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") throw new Error("forbidden");
  return createClient();
}

async function run(fn: (s: Awaited<ReturnType<typeof createClient>>) => Promise<ActionState>): Promise<ActionState> {
  try {
    const s = await adminClient();
    const res = await fn(s);
    if (res.ok) revalidatePath("/admin", "layout");
    return res;
  } catch (e) {
    if (e instanceof Error && e.message === "forbidden") return { error: "Administrator access required" };
    console.error(e);
    return { error: "Something went wrong" };
  }
}

export async function activateSubscription(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ cycle: z.enum(["monthly", "annual"]), notes: z.string().max(500).optional() }).safeParse(formObject(fd));
  if (!p.success) return zodErrors(p.error);
  return run(async (s) => {
    const { error } = await s.rpc("admin_activate_subscription", { p_user_id: userId, p_cycle: p.data.cycle, p_notes: p.data.notes || null, p_payment_id: null });
    return error ? { error: dbError(error) } : { ok: true, message: "Subscription activated" };
  });
}

export async function extendSubscription(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ days: z.coerce.number().int().min(1, "At least 1 day").max(730), notes: z.string().max(500).optional() }).safeParse(formObject(fd));
  if (!p.success) return zodErrors(p.error);
  return run(async (s) => {
    const { error } = await s.rpc("admin_extend_subscription", { p_user_id: userId, p_days: p.data.days, p_notes: p.data.notes || null });
    return error ? { error: dbError(error) } : { ok: true, message: `Extended by ${p.data.days} days` };
  });
}

export async function suspendSubscription(userId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ reason: z.string().trim().min(3, "Give a reason").max(500) }).safeParse(formObject(fd));
  if (!p.success) return zodErrors(p.error);
  return run(async (s) => {
    const { error } = await s.rpc("admin_suspend_subscription", { p_user_id: userId, p_reason: p.data.reason });
    return error ? { error: dbError(error) } : { ok: true, message: "Subscription suspended" };
  });
}

export async function reactivateSubscription(userId: string): Promise<ActionState> {
  return run(async (s) => {
    const { error } = await s.rpc("admin_reactivate_subscription", { p_user_id: userId, p_notes: null });
    return error ? { error: dbError(error) } : { ok: true, message: "Subscription reactivated" };
  });
}

export async function reviewPayment(paymentId: string, approve: boolean, _: ActionState, fd: FormData): Promise<ActionState> {
  const notes = String(fd.get("notes") ?? "").trim().slice(0, 1000);
  if (!approve && notes.length < 3) return { error: "Please give a reason for rejecting", fieldErrors: { notes: ["Reason required"] } };
  return run(async (s) => {
    const { error } = await s.rpc("admin_review_payment", { p_payment_id: paymentId, p_approve: approve, p_notes: notes || null });
    return error ? { error: dbError(error) } : { ok: true, message: approve ? "Payment verified and subscription activated" : "Payment rejected" };
  });
}

export async function saveAppSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const opt = (n: number) => z.string().trim().max(n).optional().transform((v) => v || null);
  const p = z.object({
    monthly_price: z.coerce.number().min(0).max(1_000_000),
    annual_price: z.coerce.number().min(0).max(1_000_000),
    trial_days: z.coerce.number().int().min(0).max(90),
    bank_name: opt(120), account_name: opt(120), account_number: opt(60),
    payment_instructions: opt(2000), support_email: opt(200), support_phone: opt(40),
  }).safeParse(formObject(fd));
  if (!p.success) return zodErrors(p.error);
  return run(async (s) => {
    const profile = await getProfile();
    const { error } = await s.from("app_settings").update({ ...p.data, updated_by: profile!.id }).eq("id", true);
    return error ? { error: dbError(error) } : { ok: true, message: "Settings saved" };
  });
}
