"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { REQUEST_CATEGORIES } from "@/lib/constants";
import type { ActionState, RequestStatus } from "@/lib/types";

const refresh = () => revalidatePath("/", "layout");
const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

const requestSchema = z.object({
  room_id: z.uuid({ error: "Select a room" }),
  category: z.enum(REQUEST_CATEGORIES as [string, ...string[]], { error: "Choose a request type" }),
  details: optional(500),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  assigned_user_id: z.string().optional().transform((v) => (v ? v : null)).pipe(z.uuid().nullable()),
});

export async function createRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = requestSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  if (parsed.data.category === "other" && !parsed.data.details) {
    return { error: "Describe the request.", fieldErrors: { details: ["Describe the request"] } };
  }
  return withUser(async ({ supabase }) => {
    const { data: room } = await supabase.from("rooms").select("id,property_id").eq("id", parsed.data.room_id).maybeSingle();
    if (!room) return { error: "Room not found" };
    const { error } = await supabase.from("service_requests").insert({ ...parsed.data, property_id: room.property_id, source: "owner" });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Request created" };
  });
}

export async function setRequestStatus(id: string, status: RequestStatus): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("service_requests").update({ status }).eq("id", id);
    if (error) return { error: dbError(error) };
    refresh();
    const msg: Partial<Record<RequestStatus, string>> = {
      acknowledged: "Request accepted",
      in_progress: "Request started",
      completed: "Request completed",
      cancelled: "Request cancelled",
    };
    return { ok: true, message: msg[status] ?? "Updated" };
  });
}

export async function assignRequest(id: string, userId: string | null): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase
      .from("service_requests")
      .update({ assigned_user_id: userId, ...(userId ? {} : { assigned_name: null }) })
      .eq("id", id);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: userId ? "Request assigned" : "Assignment removed" };
  });
}

export async function setRoomFlag(roomId: string, flag: "dnd" | "make_up_requested" | "", value: boolean): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const patch = flag === "dnd" ? { dnd: value } : flag === "make_up_requested" ? { make_up_requested: value } : { dnd: false, make_up_requested: false };
    const { error } = await supabase.from("rooms").update(patch).eq("id", roomId);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: flag === "dnd" ? (value ? "Do Not Disturb on" : "Do Not Disturb off") : value ? "Make Up Room requested" : "Make Up Room cleared" };
  });
}

export async function regenerateRoomQr(roomId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("regenerate_room_token", { p_room_id: roomId });
    if (error) return { error: dbError(error) };
    revalidatePath("/rooms/qr");
    revalidatePath(`/rooms/${roomId}`);
    return { ok: true, message: "New QR code created — print it and replace the old one" };
  });
}

