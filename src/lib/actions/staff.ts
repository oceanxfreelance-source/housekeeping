"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, zodErrors } from "@/lib/actions/helpers";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { boatPassSchema, leaveSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

/**
 * Staff actions only call SECURITY DEFINER functions that re-check, in the
 * database, that the caller is an active member of a team with an active
 * subscription. Staff never get direct table access.
 */
async function call(fn: string, args: Record<string, unknown>, message: string): Promise<ActionState> {
  try {
    const user = await getUser();
    if (!user) return { error: "Your session has expired. Please sign in again." };
    const supabase = await createClient();
    const { error } = await supabase.rpc(fn, args);
    if (error) return { error: error.code === "42501" || error.code === "P0002" ? error.message : dbError(error) };
    revalidatePath("/staff");
    return { ok: true, message };
  } catch (e) {
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function staffTask(taskId: string, action: "claim" | "start" | "complete" | "refused" | "dnd" | "reopen"): Promise<ActionState> {
  const msg = {
    claim: "Task is yours",
    start: "Cleaning started — timer running",
    complete: "Room cleaned. Great job!",
    refused: "Logged: guest refused service",
    dnd: "Logged: Do Not Disturb, service skipped",
    reopen: "Task is back on your list",
  }[action];
  if (!msg) return { error: "Unknown action" };
  return call("staff_task_action", { p_task_id: taskId, p_action: action, p_notes: null }, msg);
}

export async function staffCompleteTask(taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ notes: z.string().trim().max(1000).optional() }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return call("staff_task_action", { p_task_id: taskId, p_action: "complete", p_notes: parsed.data.notes || null }, "Room cleaned. Great job!");
}

export async function staffRequest(requestId: string, action: "accept" | "start" | "complete"): Promise<ActionState> {
  const msg = { accept: "Request accepted — the guest is waiting", start: "On it", complete: "Request completed" }[action];
  return call("staff_request_action", { p_request_id: requestId, p_action: action, p_notes: null }, msg);
}

export async function staffSetFlag(roomId: string, flag: "dnd" | "make_up_room", value: boolean): Promise<ActionState> {
  const label = flag === "dnd" ? "Do Not Disturb" : "Make Up Room";
  return call("staff_set_room_flag", { p_room_id: roomId, p_flag: flag, p_value: value }, `${label} ${value ? "on" : "off"}`);
}

export async function staffReportIssue(roomId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({
    title: z.string().trim().min(1, "Describe the problem").max(160),
    details: z.string().trim().max(1000).optional(),
  }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return call("staff_report_issue", { p_room_id: roomId, p_title: parsed.data.title, p_details: parsed.data.details || null }, "Issue reported to your manager");
}

export async function staffRequestLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = leaveSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const d = parsed.data;
  return call("staff_request_leave", { p_type: d.leave_type, p_start: d.start_date, p_end: d.end_date, p_reason: d.reason }, "Leave request sent to your manager");
}

export async function staffRequestBoatPass(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = boatPassSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const d = parsed.data;
  return call("staff_request_boat_pass", {
    p_travel_date: d.travel_date, p_depart_time: d.depart_time, p_return_date: d.return_date,
    p_return_time: d.return_time, p_destination: d.destination, p_reason: d.reason,
  }, "Boat pass request sent to your manager");
}

export async function staffCancelRequest(kind: "leave" | "boat", id: string): Promise<ActionState> {
  if (kind !== "leave" && kind !== "boat") return { error: "Unknown request" };
  return call("staff_cancel_request", { p_kind: kind, p_id: id }, "Request withdrawn");
}
