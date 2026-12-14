"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/types";

const roleSchema = z.enum(["housekeeping", "maintenance", "supervisor"]);
const phone = z.string().trim().max(40).optional().transform((v) => (v ? v : null));

const newStaffSchema = z.object({
  display_name: z.string().trim().min(1, "Name is required").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  role: roleSchema,
  phone,
});

const editStaffSchema = z.object({
  display_name: z.string().trim().min(1, "Name is required").max(80),
  role: roleSchema,
  phone,
});

const NO_SERVICE_KEY =
  "Staff accounts need the server key (SUPABASE_SERVICE_ROLE_KEY). Ask your OceanX administrator to configure it.";

/** Owners only: staff accounts can never manage a team. */
async function assertOwner(): Promise<string | null> {
  const profile = await getProfile();
  if (!profile || profile.account_type !== "owner") return "Only the business owner can manage the team.";
  return null;
}

export async function addStaff(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = newStaffSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase, userId }) => {
    const denied = await assertOwner();
    if (denied) return { error: denied };
    const admin = createAdminClient();
    if (!admin) return { error: NO_SERVICE_KEY };
    const { count } = await supabase.from("team_members").select("id", { count: "exact", head: true });
    if ((count ?? 0) >= 50) return { error: "You can have up to 50 team members." };

    const d = parsed.data;
    const { data: created, error } = await admin.auth.admin.createUser({
      email: d.email,
      password: d.password,
      email_confirm: true,
      user_metadata: { full_name: d.display_name },
      app_metadata: { account_type: "staff" },
    });
    if (error || !created.user) {
      const msg = error?.message ?? "";
      if (/already|registered|exists/i.test(msg)) {
        return { error: "An account with this email already exists. Use a different email for each staff member.", fieldErrors: { email: ["Email already in use"] } };
      }
      return { error: msg || "Could not create the staff account." };
    }

    // Staff are not customers: mark the profile and drop the trial the sign-up trigger created.
    const staffId = created.user.id;
    const { error: profileErr } = await admin.from("profiles").update({ account_type: "staff" }).eq("id", staffId);
    if (!profileErr) {
      await admin.from("subscription_records").delete().eq("user_id", staffId);
      await admin.from("subscriptions").delete().eq("user_id", staffId);
    }
    const { error: memberErr } = profileErr
      ? { error: profileErr }
      : await admin.from("team_members").insert({
          owner_id: userId,
          user_id: staffId,
          display_name: d.display_name,
          role: d.role,
          phone: d.phone,
        });
    if (memberErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return { error: dbError(memberErr) };
    }
    revalidatePath("/settings/team");
    return { ok: true, message: `${d.display_name} can now sign in with ${d.email}` };
  });
}

export async function updateStaff(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = editStaffSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("team_members").update(parsed.data).eq("id", id).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Team member not found" };
    revalidatePath("/settings/team");
    return { ok: true, message: "Team member updated" };
  });
}

export async function setStaffActive(id: string, active: boolean): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("team_members").update({ active }).eq("id", id).select("user_id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Team member not found" };
    // Signed-in devices lose access immediately: every staff function checks "active".
    revalidatePath("/settings/team");
    return { ok: true, message: active ? "Access restored" : "Access paused — they can no longer use the staff app" };
  }, { requireSubscription: false });
}

export async function resetStaffPassword(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ password: z.string().min(8, "Use at least 8 characters").max(72) }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const admin = createAdminClient();
    if (!admin) return { error: NO_SERVICE_KEY };
    // RLS guarantees this row belongs to the signed-in owner.
    const { data: member } = await supabase.from("team_members").select("user_id,display_name").eq("id", id).maybeSingle();
    if (!member) return { error: "Team member not found" };
    const { error } = await admin.auth.admin.updateUserById(member.user_id, { password: parsed.data.password });
    if (error) return { error: error.message };
    return { ok: true, message: `New password set for ${member.display_name}` };
  }, { requireSubscription: false });
}

export async function removeStaff(id: string): Promise<ActionState> {
  return withUser(async ({ supabase }) => {
    const admin = createAdminClient();
    if (!admin) return { error: NO_SERVICE_KEY };
    const { data: member } = await supabase.from("team_members").select("user_id,display_name").eq("id", id).maybeSingle();
    if (!member) return { error: "Team member not found" };
    // Deleting the login removes the membership too; their completed work stays in your history.
    const { error } = await admin.auth.admin.deleteUser(member.user_id);
    if (error) return { error: error.message };
    revalidatePath("/settings/team");
    return { ok: true, message: `${member.display_name} was removed from your team` };
  }, { requireSubscription: false });
}
