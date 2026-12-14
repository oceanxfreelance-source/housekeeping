"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { staySchema } from "@/lib/validation";
import type { ActionState, TaskPriority } from "@/lib/types";

function revalidateStay() {
  revalidatePath("/", "layout");
}

export async function saveStay(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const parsed = staySchema.safeParse(raw);
  if (!parsed.success) return zodErrors(parsed.error);
  const checkInNow = raw.check_in_now === "on";
  return withUser(async ({ supabase }) => {
    const { data: room } = await supabase.from("rooms").select("id,property_id,capacity").eq("id", parsed.data.room_id).maybeSingle();
    if (!room) return { error: "Room not found", fieldErrors: { room_id: ["Select a room"] } };
    if (parsed.data.number_of_guests > room.capacity) {
      return { error: `This room holds ${room.capacity} guest${room.capacity === 1 ? "" : "s"}.`, fieldErrors: { number_of_guests: [`Room capacity is ${room.capacity}`] } };
    }
    const payload = { ...parsed.data, property_id: room.property_id };
    const q = id
      ? supabase.from("stays").update(payload).eq("id", id).select("id").single()
      : supabase.from("stays").insert(payload).select("id").single();
    const { data, error } = await q;
    if (error) {
      const msg = dbError(error);
      return { error: msg, fieldErrors: msg.includes("already booked") ? { arrival_date: [msg] } : undefined };
    }
    revalidateStay();
    if (!id && checkInNow) {
      const { error: ciErr } = await supabase.rpc("check_in_stay", { p_stay_id: data.id, p_override: false });
      if (ciErr) {
        return { ok: true, message: `Stay saved, but check-in failed: ${dbError(ciErr)}`, redirectTo: `/stays/${data.id}` };
      }
      return { ok: true, message: "Guest checked in", redirectTo: `/stays/${data.id}` };
    }
    return { ok: true, message: id ? "Stay updated" : "Reservation created", redirectTo: `/stays/${data.id}` };
  });
}

export async function checkIn(stayId: string, override = false): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("check_in_stay", { p_stay_id: stayId, p_override: override });
    if (error) return { error: dbError(error) };
    revalidateStay();
    return { ok: true, message: "Guest checked in" };
  });
}

export async function checkOut(stayId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      create_task: z.string().optional(),
      assigned_to: z.string().trim().max(120).optional(),
      priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
      notes: z.string().trim().max(1000).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data: taskId, error } = await supabase.rpc("check_out_stay", {
      p_stay_id: stayId,
      p_create_task: parsed.data.create_task === "on",
      p_assigned_to: parsed.data.assigned_to || null,
      p_priority: parsed.data.priority as TaskPriority,
      p_notes: parsed.data.notes || null,
    });
    if (error) return { error: dbError(error) };
    revalidateStay();
    return {
      ok: true,
      message: taskId ? "Checked out — cleaning task created" : "Checked out — room marked as requiring cleaning",
      data: { taskId },
    };
  });
}

export async function updateDeparture(stayId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({ expected_checkout_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date") })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("stays").update(parsed.data).eq("id", stayId);
    if (error) {
      const msg = dbError(error);
      return { error: msg, fieldErrors: { expected_checkout_date: [msg] } };
    }
    revalidateStay();
    return { ok: true, message: "Departure date updated" };
  });
}

export async function cancelStay(stayId: string, noShow: boolean): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("stays").update({ status: noShow ? "no_show" : "cancelled" })
      .eq("id", stayId).eq("status", "reserved").select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Only reserved stays can be cancelled." };
    revalidateStay();
    return { ok: true, message: noShow ? "Marked as no-show" : "Reservation cancelled" };
  });
}

export async function reinstateStay(stayId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("stays").update({ status: "reserved" }).eq("id", stayId);
    if (error) return { error: dbError(error) };
    revalidateStay();
    return { ok: true, message: "Reservation reinstated" };
  });
}

export async function deleteStay(stayId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("stays").delete().eq("id", stayId).in("status", ["reserved", "cancelled", "no_show"]).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Stays that have been checked in are part of guest history and cannot be deleted." };
    revalidateStay();
    return { ok: true, message: "Reservation deleted", redirectTo: "/stays" };
  });
}
