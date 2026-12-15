"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { memberScheduleSchema, ownerBoatPassSchema, ownerLeaveSchema, shiftSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

/**
 * Owner actions for the Team module. They run as the signed-in owner, so RLS
 * limits every query to their own team; status rules live in the database.
 */
const refresh = () => revalidatePath("/team");
const kindSchema = z.enum(["leave", "boat"]);

export async function saveShift(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = shiftSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const d = parsed.data;
  if ((d.start_time && !d.end_time) || (!d.start_time && d.end_time)) return { error: "Enter both a start and an end time, or neither" };
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("roster_shifts").upsert(d, { onConflict: "member_id,shift_date" });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Roster updated" };
  });
}

export async function clearShift(memberId: string, date: string): Promise<ActionState> {
  if (!z.uuid().safeParse(memberId).success || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Invalid shift" };
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("roster_shifts").delete().eq("member_id", memberId).eq("shift_date", date);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Shift removed" };
  });
}

export async function copyWeek(from: string, to: string): Promise<ActionState> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return { error: "Invalid week" };
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.rpc("copy_roster_week", { p_from: from, p_to: to });
    if (error) return { error: dbError(error) };
    refresh();
    const n = Number(data ?? 0);
    return { ok: true, message: n ? `Copied ${n} shift${n === 1 ? "" : "s"} from last week` : "Nothing to copy: last week is empty or this week is already planned" };
  });
}

export async function decideRequest(kind: "leave" | "boat", id: string, approve: boolean, _?: ActionState, fd?: FormData): Promise<ActionState> {
  if (!kindSchema.safeParse(kind).success || !z.uuid().safeParse(id).success) return { error: "Invalid request" };
  const note = z.string().trim().max(500).optional().safeParse(fd?.get("note") ?? undefined);
  if (!note.success) return { error: "The note is too long" };
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("decide_team_request", { p_kind: kind, p_id: id, p_approve: approve, p_note: note.data || null });
    if (error) return { error: error.code === "P0002" ? error.message : dbError(error) };
    refresh();
    return { ok: true, message: `${kind === "leave" ? "Leave" : "Boat pass"} ${approve ? "approved" : "rejected"}` };
  });
}

export async function cancelTeamRequest(kind: "leave" | "boat", id: string): Promise<ActionState> {
  if (!kindSchema.safeParse(kind).success || !z.uuid().safeParse(id).success) return { error: "Invalid request" };
  return withUser(async ({ supabase }) => {
    const table = kind === "leave" ? "leave_requests" : "boat_passes";
    const { data, error } = await supabase.from(table).update({ status: "cancelled" }).eq("id", id).in("status", ["pending", "approved"]).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "This request can no longer be cancelled" };
    refresh();
    return { ok: true, message: kind === "leave" ? "Leave cancelled" : "Boat pass cancelled" };
  });
}

export async function addLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ownerLeaveSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("leave_requests").insert({ ...parsed.data, status: "approved", requested_by: "owner" });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Leave added and approved" };
  });
}

export async function addBoatPass(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = ownerBoatPassSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("boat_passes").insert({ ...parsed.data, status: "approved", requested_by: "owner" });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Boat pass issued" };
  });
}

export async function saveMemberSchedule(memberId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = memberScheduleSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const offDays = [...new Set(fd.getAll("off_days").map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).sort();
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("team_members")
      .update({ off_days: offDays, annual_leave_days: parsed.data.annual_leave_days }).eq("id", memberId).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Team member not found" };
    refresh();
    return { ok: true, message: "Off days and leave allowance saved" };
  });
}
