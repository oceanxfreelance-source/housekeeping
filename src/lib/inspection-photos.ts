import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { INSPECTION_BUCKET } from "@/lib/inspections";

/** Signed, short-lived URLs for inspection photos. Storage RLS limits them to the caller's business. */
export async function signInspectionPhotos(supabase: Awaited<ReturnType<typeof createClient>>, paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (unique.length === 0) return {} as Record<string, string>;
  const { data } = await supabase.storage.from(INSPECTION_BUCKET).createSignedUrls(unique, 3600);
  return Object.fromEntries((data ?? []).filter((s) => s.signedUrl && s.path).map((s) => [s.path!, s.signedUrl])) as Record<string, string>;
}
