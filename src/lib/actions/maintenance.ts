"use server";
import { revalidatePath } from "next/cache";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { maintenanceSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

export async function saveMaintenance(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = maintenanceSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { take_out_of_service, ...data } = parsed.data;
  return withUser(async ({ supabase }) => {
    const { data: room, error: roomErr } = await supabase.from("rooms").select("id,property_id").eq("id", data.room_id).single();
    if (roomErr || !room) return { error: "Room not found" };
    const payload = { ...data, property_id: room.property_id };
    const { error } = id
      ? await supabase.from("maintenance_records").update(payload).eq("id", id)
      : await supabase.from("maintenance_records").insert(payload);
    if (error) return { error: dbError(error) };
    if (take_out_of_service) {
      await supabase.from("rooms").update({ out_of_service: true }).eq("id", room.id);
    }
    revalidatePath(`/rooms/${room.id}`);
    revalidatePath("/maintenance");
    return { ok: true, message: id ? "Maintenance record updated" : "Maintenance issue recorded" };
  });
}

export async function resolveMaintenance(id: string, returnToService: boolean): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase
      .from("maintenance_records").update({ status: "resolved" }).eq("id", id).select("room_id").single();
    if (error) return { error: dbError(error) };
    if (returnToService) {
      const { count } = await supabase
        .from("maintenance_records").select("id", { count: "exact", head: true })
        .eq("room_id", data.room_id).neq("status", "resolved");
      if (!count) await supabase.from("rooms").update({ out_of_service: false }).eq("id", data.room_id);
    }
    revalidatePath("/maintenance");
    return { ok: true, message: "Marked as resolved" };
  });
}

export async function deleteMaintenance(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.from("maintenance_records").delete().eq("id", id);
    if (error) return { error: dbError(error) };
    revalidatePath("/maintenance");
    return { ok: true, message: "Maintenance record deleted" };
  });
}
