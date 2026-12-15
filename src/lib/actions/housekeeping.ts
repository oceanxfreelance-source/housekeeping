"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { taskSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const refresh = () => revalidatePath("/", "layout");

export async function saveTask(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = taskSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data: room } = await supabase.from("rooms").select("id,property_id").eq("id", parsed.data.room_id).maybeSingle();
    if (!room) return { error: "Room not found" };
    const payload = { ...parsed.data, property_id: room.property_id };
    const q = id
      ? supabase.from("housekeeping_tasks").update(payload).eq("id", id).select("id").single()
      : supabase.from("housekeeping_tasks").insert(payload).select("id").single();
    const { data, error } = await q;
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: id ? "Cleaning task updated" : "Cleaning task created", redirectTo: `/housekeeping/${data.id}` };
  });
}

export async function startCleaning(taskId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("start_cleaning", { p_task_id: taskId });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Cleaning started — timer running" };
  });
}

export async function completeCleaning(taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ notes: z.string().trim().max(1000).optional() }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.rpc("complete_cleaning", { p_task_id: taskId, p_notes: parsed.data.notes || null });
    if (error) return { error: dbError(error) };
    refresh();
    const mins = Math.round(((data as { duration_seconds: number | null })?.duration_seconds ?? 0) / 60);
    return { ok: true, message: `Cleaning completed in ${mins < 1 ? "under a minute" : `${mins} min`}` };
  });
}

export async function quickCompleteCleaning(taskId: string): Promise<ActionState> {
  const fd = new FormData();
  return completeCleaning(taskId, {}, fd);
}

export async function cancelCleaning(taskId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("cancel_cleaning", { p_task_id: taskId });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Cleaning task cancelled" };
  });
}

export async function reopenTask(taskId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("housekeeping_tasks").update({ status: "pending" }).eq("id", taskId).eq("status", "cancelled");
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Task reopened" };
  });
}

export async function assignTask(taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ assigned_to: z.string().trim().max(120) }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("housekeeping_tasks").update({ assigned_to: parsed.data.assigned_to || null }).eq("id", taskId);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: parsed.data.assigned_to ? `Assigned to ${parsed.data.assigned_to}` : "Assignment cleared" };
  });
}

export async function addTaskNote(taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ note: z.string().trim().min(1, "Write a note").max(500) }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data: t } = await supabase.from("housekeeping_tasks").select("notes").eq("id", taskId).single();
    const notes = [t?.notes, parsed.data.note].filter(Boolean).join("\n").slice(0, 2000);
    const { error } = await supabase.from("housekeeping_tasks").update({ notes }).eq("id", taskId);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: "Note added" };
  });
}

export async function deleteTask(taskId: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("housekeeping_tasks").delete().eq("id", taskId).in("status", ["pending", "cancelled"]).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Only pending or cancelled tasks can be deleted. Completed tasks are kept as cleaning history." };
    refresh();
    return { ok: true, message: "Task deleted", redirectTo: "/housekeeping" };
  });
}

export async function skipCleaning(taskId: string, reason: "refused" | "dnd"): Promise<ActionState> {
  if (reason !== "refused" && reason !== "dnd") return { error: "Choose Refused or DND" };
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("skip_cleaning", { p_task_id: taskId, p_reason: reason, p_notes: null });
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: reason === "refused" ? "Logged: guest refused service" : "Logged: Do Not Disturb, service skipped" };
  });
}
