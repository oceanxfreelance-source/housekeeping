import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client. SERVER ONLY — bypasses RLS, so it is used for exactly
 * two narrow jobs: creating pre-confirmed accounts at sign-up and granting the
 * admin role to emails listed in OCEANX_ADMIN_EMAILS. Never import this from a
 * client component; the key is never exposed to the browser.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Emails that should always be OceanX administrators (server-side env, comma separated). */
export function bootstrapAdminEmails(): string[] {
  return (process.env.OCEANX_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
