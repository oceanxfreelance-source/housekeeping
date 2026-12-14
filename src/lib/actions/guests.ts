"use server";
import { revalidatePath } from "next/cache";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { guestSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

export async function saveGuest(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = guestSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const returnTo = fd.get("return_to");
  return withUser(async ({ supabase }) => {
    const q = id
      ? supabase.from("guests").update(parsed.data).eq("id", id).select("id").single()
      : supabase.from("guests").insert(parsed.data).select("id").single();
    const { data, error } = await q;
    if (error) return { error: dbError(error) };
    revalidatePath("/guests");
    const to = typeof returnTo === "string" && returnTo.startsWith("/") ? returnTo.replace("{id}", data.id) : `/guests/${data.id}`;
    return { ok: true, message: id ? "Guest updated" : "Guest added", redirectTo: to, data: { id: data.id } };
  });
}

/** Inline guest creation used from the stay form (no navigation). */
export async function quickCreateGuest(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = guestSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("guests").insert(parsed.data).select("id,full_name,phone").single();
    if (error) return { error: dbError(error) };
    return { ok: true, message: "Guest added", data };
  });
}

export async function deleteGuest(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { count: stays } = await supabase.from("stays").select("id", { count: "exact", head: true }).eq("guest_id", id);
    if (stays) return { error: "This guest has stay history. Guest records with stays are kept permanently." };
    const { error } = await supabase.from("guests").delete().eq("id", id);
    if (error) return { error: dbError(error) };
    revalidatePath("/guests");
    return { ok: true, message: "Guest deleted", redirectTo: "/guests" };
  });
}
