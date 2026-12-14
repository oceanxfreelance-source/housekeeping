import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { bootstrapAdminEmails, createAdminClient } from "@/lib/supabase/admin";
import type { MySubscription, Profile, Property } from "@/lib/types";

/** Verified user for this request (validated with Supabase Auth, not just the cookie). */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const profile = (data as Profile) ?? null;
  // Grant the admin role to emails configured in OCEANX_ADMIN_EMAILS (server-side only).
  if (profile && profile.role !== "admin" && user.email && bootstrapAdminEmails().includes(user.email.toLowerCase())) {
    const admin = createAdminClient();
    if (admin) {
      const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", user.id);
      if (!error) return { ...profile, role: "admin" } as Profile;
    }
  }
  return profile;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireProfile(): Promise<Profile> {
  await requireUser();
  const profile = await getProfile();
  if (!profile) redirect("/login");
  return profile;
}

/** Server-side admin check. The database independently re-verifies on every admin RPC. */
export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect("/dashboard");
  return profile;
}

export const getSubscription = cache(async (): Promise<MySubscription | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_subscription");
  return ((data as MySubscription[] | null) ?? [])[0] ?? null;
});

export const getProperties = cache(async (): Promise<Property[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("properties").select("*").order("name");
  return (data as Property[]) ?? [];
});

/** Timezone to use when no specific property is in context. */
export async function defaultTimezone(): Promise<string> {
  const [profile, props] = await Promise.all([getProfile(), getProperties()]);
  const def = props.find((p) => p.id === profile?.default_property_id) ?? props[0];
  return def?.timezone ?? profile?.timezone ?? "Indian/Maldives";
}
