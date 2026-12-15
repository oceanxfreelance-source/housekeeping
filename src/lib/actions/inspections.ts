"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, zodErrors } from "@/lib/actions/helpers";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { INSPECTION_BUCKET, MAX_INSPECTION_PHOTOS } from "@/lib/inspections";
import type { ActionState } from "@/lib/types";

/**
 * Inspections are written only through SECURITY DEFINER database functions
 * that decide who may act: the owner, an active supervisor, or (for "fixed")
 * the room attendant the follow-up was sent to. These actions just upload the
 * photos into the business's private folder and call those functions.
 */
type Supa = Awaited<ReturnType<typeof createClient>>;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function businessFolder(supabase: Supa, userId: string) {
  const { data } = await supabase.rpc("staff_employer");
  return (data as string | null) ?? userId;
}

async function upload(supabase: Supa, folder: string, files: File[]): Promise<{ paths: string[]; error?: string }> {
  const paths: string[] = [];
  for (const file of files) {
    const ext = TYPES[file.type];
    if (!ext) return { paths, error: "Photos must be JPG, PNG or WebP images" };
    if (file.size > 5 * 1024 * 1024) return { paths, error: "Each photo must be 5 MB or smaller" };
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(INSPECTION_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) return { paths, error: "A photo could not be uploaded. Please try again." };
    paths.push(path);
  }
  return { paths };
}

const files = (fd: FormData, name: string) => fd.getAll(name).filter((f): f is File => f instanceof File && f.size > 0);

function message(error: { code?: string; message: string }) {
  return ["42501", "P0001", "P0002"].includes(error.code ?? "") ? error.message : dbError(error);
}

function refresh(taskId?: string) {
  revalidatePath("/staff");
  revalidatePath("/housekeeping");
  if (taskId) revalidatePath(`/housekeeping/${taskId}`);
}

const inspectSchema = z.object({
  result: z.enum(["passed", "needs_fix"], { message: "Choose Passed or Needs fixing" }),
  notes: z.string().trim().max(1000).optional(),
});

export async function inspectTask(taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = inspectSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const photos = files(fd, "photos");
  if (photos.length > MAX_INSPECTION_PHOTOS) return { error: `Add up to ${MAX_INSPECTION_PHOTOS} photos` };
  const passed = parsed.data.result === "passed";
  if (!passed && !parsed.data.notes && photos.length === 0) {
    return { error: "Say what needs fixing or add a photo", fieldErrors: { notes: ["Say what needs fixing"] } };
  }
  try {
    const user = await getUser();
    if (!user) return { error: "Your session has expired. Please sign in again." };
    const supabase = await createClient();
    const up = await upload(supabase, await businessFolder(supabase, user.id), photos);
    if (up.error) {
      if (up.paths.length) await supabase.storage.from(INSPECTION_BUCKET).remove(up.paths);
      return { error: up.error };
    }
    const { error } = await supabase.rpc("inspect_task", {
      p_task_id: taskId, p_passed: passed, p_notes: parsed.data.notes || null, p_photo_paths: up.paths,
    });
    if (error) {
      if (up.paths.length) await supabase.storage.from(INSPECTION_BUCKET).remove(up.paths);
      return { error: message(error) };
    }
    refresh(taskId);
    return { ok: true, message: passed ? "Room passed inspection" : "Sent to the room attendant to fix" };
  } catch (e) {
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function fixInspection(id: string, taskId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ note: z.string().trim().max(1000).optional() }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const photo = files(fd, "photos").slice(0, 1);
  try {
    const user = await getUser();
    if (!user) return { error: "Your session has expired. Please sign in again." };
    const supabase = await createClient();
    const up = await upload(supabase, await businessFolder(supabase, user.id), photo);
    if (up.error) return { error: up.error };
    const { error } = await supabase.rpc("fix_inspection", {
      p_id: id, p_note: parsed.data.note || null, p_photo_path: up.paths[0] ?? null,
    });
    if (error) {
      if (up.paths.length) await supabase.storage.from(INSPECTION_BUCKET).remove(up.paths);
      return { error: message(error) };
    }
    refresh(taskId);
    return { ok: true, message: "Marked fixed. Your supervisor will check it again." };
  } catch (e) {
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}
