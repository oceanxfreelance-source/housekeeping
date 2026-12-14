"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_CATEGORIES } from "@/lib/constants";
import type { ActionState } from "@/lib/types";

const token = z.string().regex(/^[0-9a-f]{64}$/);

/** Public (no login): guests act only through token-checked, rate-limited database functions. */
export async function submitGuestRequest(roomToken: string, category: string, details: string, guestName: string): Promise<ActionState> {
  const parsed = z.object({
    token,
    category: z.enum(REQUEST_CATEGORIES as [string, ...string[]]),
    details: z.string().trim().max(500),
    guestName: z.string().trim().max(80),
  }).safeParse({ token: roomToken, category, details, guestName });
  if (!parsed.success) return { error: "Please check your request and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_guest_request", {
    p_token: parsed.data.token,
    p_category: parsed.data.category,
    p_details: parsed.data.details || null,
    p_guest_name: parsed.data.guestName || null,
  });
  if (error) return { error: error.code === "P0001" ? error.message : "We couldn't send your request. Please call reception." };
  return { ok: true, message: "Request sent! Our team has been notified." };
}

export async function setGuestFlag(roomToken: string, flag: "dnd" | "make_up_room", value: boolean): Promise<ActionState> {
  if (!token.safeParse(roomToken).success) return { error: "This QR code is not valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("guest_set_flag", { p_token: roomToken, p_flag: flag, p_value: value });
  if (error) return { error: error.code === "P0001" ? error.message : "Something went wrong. Please call reception." };
  const label = flag === "dnd" ? "Do Not Disturb" : "Make Up Room";
  return { ok: true, message: `${label} ${value ? "is on" : "turned off"}` };
}
