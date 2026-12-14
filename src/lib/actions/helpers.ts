import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth";
import { assertSubscriptionAccess, SubscriptionRequiredError } from "@/lib/subscription";
import type { ActionState } from "@/lib/types";

type Ctx = { supabase: Awaited<ReturnType<typeof createClient>>; userId: string };

/** Runs a mutation for the signed-in user with an active subscription. */
export async function withUser(
  fn: (ctx: Ctx) => Promise<ActionState>,
  opts: { requireSubscription?: boolean } = { requireSubscription: true },
): Promise<ActionState> {
  try {
    const user = await getUser();
    if (!user) return { error: "Your session has expired. Please sign in again." };
    if (opts.requireSubscription !== false) await assertSubscriptionAccess();
    const supabase = await createClient();
    return await fn({ supabase, userId: user.id });
  } catch (e) {
    if (e instanceof SubscriptionRequiredError) return { error: e.message };
    // Re-throw Next.js navigation (redirect/notFound) signals.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

/** Translate database errors into user-friendly messages. */
export function dbError(error: { message: string; code?: string; details?: string | null } | null): string {
  if (!error) return "Unknown error";
  const m = error.message ?? "";
  if (m.includes("stays_no_overlap") || (error.code === "23P01")) {
    return "This room is already booked for some of those dates. Choose different dates or another room.";
  }
  if (m.includes("stays_one_checked_in_per_room")) return "Another guest is already checked in to this room.";
  if (m.includes("rooms_property_number_uidx")) return "A room with this number already exists in this property.";
  if (m.includes("stays_dates_valid")) return "Expected check-out must be after the arrival date.";
  if (error.code === "23503") {
    if (m.includes("guests")) return "This guest has stay history and cannot be deleted. Guest history is kept permanently.";
    return "This record is linked to other records and cannot be changed this way.";
  }
  if (error.code === "23514") return "Some values are not valid. Please check the form.";
  if (error.code === "42501") return "You do not have permission to do that.";
  if (error.code === "PGRST116") return "Record not found.";
  // Exceptions raised by our own business-rule functions are already readable.
  if (error.code === "P0001") return m;
  return m || "Database error";
}

export function zodErrors(err: z.ZodError): ActionState {
  return { error: "Please fix the highlighted fields.", fieldErrors: z.flattenError(err).fieldErrors as Record<string, string[]> };
}

export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}
