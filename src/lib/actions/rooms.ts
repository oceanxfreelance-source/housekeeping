"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { roomSchema } from "@/lib/validation";
import type { ActionState, HousekeepingState } from "@/lib/types";

export async function saveRoom(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = roomSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const q = id
      ? supabase.from("rooms").update(parsed.data).eq("id", id).select("id").single()
      : supabase.from("rooms").insert(parsed.data).select("id").single();
    const { data, error } = await q;
    if (error) return { error: dbError(error) };
    revalidatePath("/rooms");
    return { ok: true, message: id ? "Room updated" : "Room added", redirectTo: `/rooms/${data.id}` };
  });
}

/** Quickly add several rooms (e.g. 101-110) to a property. */
export async function bulkCreateRooms(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      property_id: z.uuid({ error: "Select a property" }),
      from: z.coerce.number().int().min(0).max(99999),
      to: z.coerce.number().int().min(0).max(99999),
      prefix: z.string().trim().max(8).optional(),
      room_type: z.string().trim().min(1).max(60),
      capacity: z.coerce.number().int().min(1).max(50),
    })
    .refine((v) => v.to >= v.from && v.to - v.from < 200, { message: "Range must contain 1–200 rooms", path: ["to"] })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { property_id, from, to, prefix, room_type, capacity } = parsed.data;
  return withUser(async ({ supabase }) => {
    const rows = Array.from({ length: to - from + 1 }, (_, i) => ({
      property_id, room_type, capacity, room_number: `${prefix ?? ""}${from + i}`,
    }));
    const { error } = await supabase.from("rooms").insert(rows);
    if (error) return { error: dbError(error) };
    revalidatePath("/rooms");
    return { ok: true, message: `${rows.length} rooms added`, redirectTo: `/rooms?property=${property_id}` };
  });
}

export async function deleteRoom(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error, count } = await supabase.from("rooms").delete({ count: "exact" }).eq("id", id);
    if (error) return { error: dbError(error) };
    if (!count) return { error: "Room not found" };
    revalidatePath("/rooms");
    return { ok: true, message: "Room deleted", redirectTo: "/rooms" };
  });
}

export async function overrideRoomStatus(roomId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      status: z.enum(["clean", "dirty", "cleaned"]),
      reason: z.string().trim().min(3, "Give a short reason for the override").max(300),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("override_room_status", {
      p_room_id: roomId,
      p_status: parsed.data.status as HousekeepingState,
      p_reason: parsed.data.reason,
    });
    if (error) return { error: dbError(error) };
    revalidatePath(`/rooms/${roomId}`);
    return { ok: true, message: "Room status updated" };
  });
}

export async function setOutOfService(roomId: string, value: boolean): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("rooms").update({ out_of_service: value }).eq("id", roomId);
    if (error) return { error: dbError(error) };
    revalidatePath(`/rooms/${roomId}`);
    return { ok: true, message: value ? "Room marked out of order" : "Room returned to service" };
  });
}

export async function setDesignation(roomId: string, value: "standby" | "show" | "audit" | "shutdown" | null): Promise<ActionState> {
  if (value !== null && !["standby", "show", "audit", "shutdown"].includes(value)) return { error: "Choose Standby, Show, Audit or Shutdown" };
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("rooms").update({ designation: value }).eq("id", roomId);
    if (error) return { error: dbError(error) };
    revalidatePath("/", "layout");
    const names = { standby: "Standby (STB)", show: "Show villa", audit: "Audit villa", shutdown: "Shutdown villa" } as const;
    return { ok: true, message: value ? `Marked as ${names[value]}` : "Villa designation cleared" };
  });
}
