"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { withUser } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

export async function markNotificationRead(id: string) {
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
}

export async function markAllNotificationsRead(): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    if (error) return { error: error.message };
    revalidatePath("/", "layout");
    return { ok: true, message: "All notifications marked as read" };
  }, { requireSubscription: false });
}

export async function deleteNotification(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("notifications").delete().eq("id", id);
    if (error) return { error: error.message };
    return { ok: true, message: "Notification removed" };
  }, { requireSubscription: false });
}

export async function clearReadNotifications(): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("notifications").delete().not("read_at", "is", null);
    if (error) return { error: error.message };
    return { ok: true, message: "Read notifications cleared" };
  }, { requireSubscription: false });
}

export async function refreshNotifications(): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.rpc("generate_notifications", { p_force: true });
    if (error) return { error: error.message };
    return { ok: true, message: data ? `${data} new notification${data === 1 ? "" : "s"}` : "No new reminders" };
  }, { requireSubscription: false });
}
