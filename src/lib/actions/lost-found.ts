"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, formObject, withUser, zodErrors } from "@/lib/actions/helpers";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { foundItemSchema, returnItemSchema, staffFoundItemSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const refresh = () => {
  revalidatePath("/lost-found");
  revalidatePath("/staff");
};

const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
type Supa = Awaited<ReturnType<typeof createClient>>;

/** Uploads an optional photo into "<owner id>/…" of the private lost-found bucket. Storage RLS checks the folder. */
async function uploadPhoto(supabase: Supa, ownerId: string, fd: FormData): Promise<{ path: string | null; error?: string }> {
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return { path: null };
  const ext = PHOTO_TYPES[file.type];
  if (!ext) return { path: null, error: "The photo must be a JPG, PNG or WebP image" };
  if (file.size > 5 * 1024 * 1024) return { path: null, error: "The photo must be 5 MB or smaller" };
  const path = `${ownerId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("lost-found").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { path: null, error: "The photo could not be uploaded. Please try again." };
  return { path };
}

/** "YYYY-MM-DDTHH:mm" in a timezone → ISO timestamp. */
function zonedToIso(local: string, tz: string): string {
  const guess = Date.parse(`${local.slice(0, 16)}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(guess)).map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (asLocal - guess)).toISOString();
}

export async function saveFoundItem(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = foundItemSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { found_at, ...d } = parsed.data;
  return withUser(async ({ supabase, userId }) => {
    let propertyId = d.property_id;
    if (d.room_id) {
      const { data: room } = await supabase.from("rooms").select("property_id").eq("id", d.room_id).maybeSingle();
      if (!room) return { error: "Room not found" };
      propertyId = room.property_id;
    }
    if (!propertyId) return { error: "Choose a property or a room", fieldErrors: { property_id: ["Choose a property"] } };
    const { data: prop } = await supabase.from("properties").select("timezone").eq("id", propertyId).maybeSingle();
    if (!prop) return { error: "Property not found" };

    const photo = await uploadPhoto(supabase, userId, fd);
    if (photo.error) return { error: photo.error };
    const payload: Record<string, unknown> = { ...d, property_id: propertyId };
    if (found_at) payload.found_at = zonedToIso(found_at, prop.timezone);
    if (photo.path) payload.photo_path = photo.path;

    const q = id
      ? supabase.from("lost_found_items").update(payload).eq("id", id).select("id,item_no").single()
      : supabase.from("lost_found_items").insert({ ...payload, found_by_user_id: userId }).select("id,item_no").single();
    const { data, error } = await q;
    if (error) {
      if (photo.path) await supabase.storage.from("lost-found").remove([photo.path]);
      return { error: dbError(error) };
    }
    refresh();
    const code = `LF-${String(data.item_no).padStart(4, "0")}`;
    return { ok: true, message: id ? `${code} updated` : `${code} logged — write this number on the item's tag` };
  });
}

export async function returnFoundItem(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = returnItemSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  return withUser(async ({ supabase }) => {
    const { data: cur } = await supabase.from("lost_found_items").select("notes").eq("id", id).maybeSingle();
    if (!cur) return { error: "Item not found" };
    const notes = parsed.data.notes ? [cur.notes, parsed.data.notes].filter(Boolean).join("\n").slice(0, 1000) : cur.notes;
    const { error } = await supabase.from("lost_found_items")
      .update({ status: "returned", returned_to: parsed.data.returned_to, return_method: parsed.data.return_method, notes }).eq("id", id);
    if (error) return { error: dbError(error) };
    refresh();
    return { ok: true, message: `Marked as returned to ${parsed.data.returned_to}` };
  });
}

export async function setFoundItemStatus(id: string, status: "stored" | "donated" | "disposed"): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !["stored", "donated", "disposed"].includes(status)) return { error: "Invalid request" };
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("lost_found_items").update({ status }).eq("id", id).select("id");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Item not found" };
    refresh();
    return { ok: true, message: status === "stored" ? "Item is back in storage" : `Marked as ${status}` };
  });
}

export async function deleteFoundItem(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return { error: "Invalid request" };
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.from("lost_found_items").delete().eq("id", id).select("photo_path");
    if (error) return { error: dbError(error) };
    if (!data?.length) return { error: "Item not found" };
    const paths = data.map((r) => r.photo_path).filter((p): p is string => !!p);
    if (paths.length) await supabase.storage.from("lost-found").remove(paths);
    refresh();
    return { ok: true, message: "Item deleted" };
  });
}

/** Staff log an item through a SECURITY DEFINER function; the photo goes into their employer's folder. */
export async function staffLogFoundItem(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = staffFoundItemSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  try {
    const user = await getUser();
    if (!user) return { error: "Your session has expired. Please sign in again." };
    const supabase = await createClient();
    const { data: me } = await supabase.from("team_members").select("owner_id,active").eq("user_id", user.id).maybeSingle();
    if (!me?.active) return { error: "Your staff access is not active. Please contact your manager." };
    const photo = await uploadPhoto(supabase, me.owner_id, fd);
    if (photo.error) return { error: photo.error };
    const d = parsed.data;
    const { data, error } = await supabase.rpc("staff_log_found_item", {
      p_description: d.description, p_category: d.category, p_room_id: d.room_id, p_found_location: d.found_location,
      p_storage_location: d.storage_location, p_valuable: d.valuable, p_notes: d.notes, p_photo_path: photo.path,
    });
    if (error) return { error: error.code === "42501" ? error.message : dbError(error) };
    refresh();
    return { ok: true, message: `Logged as LF-${String(data).padStart(4, "0")}. Write this number on the item's tag.` };
  } catch (e) {
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}
