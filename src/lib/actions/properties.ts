"use server";
import { revalidatePath } from "next/cache";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { propertySchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

export async function saveProperty(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = propertySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const q = id
      ? supabase.from("properties").update(parsed.data).eq("id", id).select("id").single()
      : supabase.from("properties").insert(parsed.data).select("id").single();
    const { data, error } = await q;
    if (error) return { error: dbError(error) };
    revalidatePath("/properties");
    return { ok: true, message: id ? "Property updated" : "Property created", redirectTo: `/properties/${data.id}` };
  });
}

export async function deleteProperty(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error, count } = await supabase.from("properties").delete({ count: "exact" }).eq("id", id);
    if (error) return { error: dbError(error) };
    if (!count) return { error: "Property not found" };
    revalidatePath("/properties");
    return { ok: true, message: "Property deleted", redirectTo: "/properties" };
  });
}
