"use server";
import { revalidatePath } from "next/cache";
import { withUser, dbError } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

/** Creates a labelled sample property for the signed-in user (runs under RLS). */
export async function loadSampleData(): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("load_sample_data");
    if (error) return { error: dbError(error) };
    revalidatePath("/", "layout");
    return { ok: true, message: "Sample guesthouse loaded — explore away!", redirectTo: "/dashboard" };
  });
}

/** Deletes everything created by loadSampleData. Real data is never touched. */
export async function removeSampleData(): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc("remove_sample_data");
    if (error) return { error: dbError(error) };
    revalidatePath("/", "layout");
    return { ok: true, message: "Sample data removed", redirectTo: "/dashboard" };
  });
}
