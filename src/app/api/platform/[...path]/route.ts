import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Server-to-server API for OceanX Admin (admin.oceanx.app), which manages
 * Housekeeping customers, payments and the plan from its Super Admin console.
 *
 * - Only a caller holding OCEANX_PLATFORM_KEY (Authorization: Bearer …) gets in;
 *   the key lives in the two servers' environment, never in a browser.
 * - Without the key set, the whole API answers 404.
 * - Every action goes through the same admin_* database functions as the
 *   Housekeeping /admin pages, so the same rules apply (for example: a payment
 *   is only marked verified by a person reviewing it; nothing is automatic).
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (s: string) => createHash("sha256").update(s).digest();

function authorized(req: NextRequest): boolean {
  const key = process.env.OCEANX_PLATFORM_KEY;
  if (!key || key.length < 32) return false;
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  return given.length > 0 && timingSafeEqual(digest(given), digest(key));
}

/** Who did it in OceanX Admin, kept in the subscription history notes. */
function actorNote(req: NextRequest, notes?: string | null): string {
  const actor = (req.headers.get("x-oceanx-actor") ?? "").replace(/[\r\n]/g, " ").trim().slice(0, 80) || "OceanX Admin";
  const n = (notes ?? "").trim();
  return `[OceanX Admin: ${actor}]${n ? ` ${n}` : ""}`.slice(0, 1000);
}

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
const fail = (status: number, error: string, fields?: Record<string, string>) => json({ error, ...(fields ? { fields } : {}) }, status);

type Db = NonNullable<ReturnType<typeof createAdminClient>>;
type Ctx = { params: Promise<{ path: string[] }> };

async function body(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

function dbFail(error: { message: string; code?: string }) {
  // Messages raised by our own functions are written for people; anything else stays private.
  if (error.code === "P0001") return fail(400, error.message);
  if (error.code === "42501") return fail(403, "Administrator access required");
  console.error("[platform]", error);
  return fail(500, "Something went wrong");
}

const SETTINGS_FIELDS = "plan_name, currency, monthly_price, annual_price, trial_days, bank_name, account_name, account_number, payment_instructions, support_email, support_phone, updated_at";

const settingsSchema = z.object({
  monthly_price: z.coerce.number().min(0).max(1_000_000),
  annual_price: z.coerce.number().min(0).max(1_000_000),
  trial_days: z.coerce.number().int().min(0).max(90),
  bank_name: z.string().trim().max(120).nullish(),
  account_name: z.string().trim().max(120).nullish(),
  account_number: z.string().trim().max(60).nullish(),
  payment_instructions: z.string().trim().max(2000).nullish(),
  support_email: z.string().trim().max(200).nullish(),
  support_phone: z.string().trim().max(40).nullish(),
});

function zFail(e: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[String(i.path[0] ?? "")] ??= i.message;
  return fail(400, "Please check the highlighted fields", fields);
}

async function handleGet(db: Db, req: NextRequest, p: string[]) {
  const sp = req.nextUrl.searchParams;
  if (p.length === 1 && p[0] === "overview") {
    const [o, s] = await Promise.all([db.rpc("admin_overview"), db.from("app_settings").select(SETTINGS_FIELDS).eq("id", true).single()]);
    if (o.error) return dbFail(o.error);
    return json({ ...(o.data as object), currency: s.data?.currency ?? "MVR" });
  }
  if (p.length === 1 && p[0] === "accounts") {
    const search = (sp.get("search") ?? "").trim().slice(0, 100) || null;
    const { data, error } = await db.rpc("admin_list_users", { p_search: search });
    return error ? dbFail(error) : json({ items: data ?? [] });
  }
  if (p.length === 2 && p[0] === "accounts" && UUID.test(p[1])) {
    const { data, error } = await db.rpc("admin_user_detail", { p_user_id: p[1] });
    if (error?.message === "User not found") return fail(404, "Account not found");
    return error ? dbFail(error) : json(data);
  }
  if (p.length === 1 && p[0] === "payments") {
    const st = sp.get("status");
    const status = st && ["submitted", "verified", "rejected"].includes(st) ? st : null;
    const { data, error } = await db.rpc("admin_list_payments", { p_status: status });
    if (error) return dbFail(error);
    const items = ((data ?? []) as { receipt_path: string | null }[]).map(({ receipt_path, ...r }) => ({ ...r, has_receipt: !!receipt_path }));
    return json({ items });
  }
  if (p.length === 3 && p[0] === "payments" && UUID.test(p[1]) && p[2] === "receipt") {
    const { data: pay } = await db.from("payment_submissions").select("receipt_path").eq("id", p[1]).maybeSingle();
    if (!pay?.receipt_path) return fail(404, "No receipt");
    // Short-lived link: OceanX Admin fetches the file straight away and passes it on.
    const { data, error } = await db.storage.from("payment-receipts").createSignedUrl(pay.receipt_path, 60);
    if (error || !data?.signedUrl) return fail(404, "No receipt");
    return json({ url: data.signedUrl, name: pay.receipt_path.split("/").pop() });
  }
  if (p.length === 1 && p[0] === "settings") {
    const { data, error } = await db.from("app_settings").select(SETTINGS_FIELDS).eq("id", true).single();
    return error ? dbFail(error) : json(data);
  }
  return fail(404, "Not found");
}

async function handleWrite(db: Db, req: NextRequest, p: string[]) {
  const b = await body(req);
  if (req.method === "PUT" && p.length === 1 && p[0] === "settings") {
    const r = settingsSchema.safeParse(b);
    if (!r.success) return zFail(r.error);
    const clean = Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, typeof v === "string" ? v || null : v ?? null]));
    const { data, error } = await db.from("app_settings").update({ ...clean, updated_by: null }).eq("id", true).select(SETTINGS_FIELDS).single();
    return error ? dbFail(error) : json(data);
  }
  if (req.method !== "POST") return fail(405, "Method not allowed");

  if (p.length === 3 && p[0] === "payments" && UUID.test(p[1]) && p[2] === "review") {
    const r = z.object({ approve: z.boolean(), notes: z.string().trim().max(900).optional() }).safeParse(b);
    if (!r.success) return zFail(r.error);
    if (!r.data.approve && (r.data.notes ?? "").length < 3) return fail(400, "Please give a reason for rejecting", { notes: "Reason required" });
    const { data, error } = await db.rpc("admin_review_payment", { p_payment_id: p[1], p_approve: r.data.approve, p_notes: actorNote(req, r.data.notes) });
    return error ? dbFail(error) : json(data);
  }

  if (p.length === 3 && p[0] === "accounts" && UUID.test(p[1])) {
    const id = p[1];
    const action = p[2];
    if (action === "activate") {
      const r = z.object({ cycle: z.enum(["monthly", "annual"]), notes: z.string().trim().max(500).optional() }).safeParse(b);
      if (!r.success) return zFail(r.error);
      const { data, error } = await db.rpc("admin_activate_subscription", { p_user_id: id, p_cycle: r.data.cycle, p_notes: actorNote(req, r.data.notes), p_payment_id: null });
      return error ? dbFail(error) : json(data);
    }
    if (action === "extend") {
      const r = z.object({ days: z.coerce.number().int().min(1, "At least 1 day").max(730), notes: z.string().trim().max(500).optional() }).safeParse(b);
      if (!r.success) return zFail(r.error);
      const { data, error } = await db.rpc("admin_extend_subscription", { p_user_id: id, p_days: r.data.days, p_notes: actorNote(req, r.data.notes || `Extended by ${r.data.days} days`) });
      return error ? dbFail(error) : json(data);
    }
    if (action === "suspend") {
      const r = z.object({ reason: z.string().trim().min(3, "Give a reason").max(500) }).safeParse(b);
      if (!r.success) return zFail(r.error);
      const { data, error } = await db.rpc("admin_suspend_subscription", { p_user_id: id, p_reason: r.data.reason });
      return error ? dbFail(error) : json(data);
    }
    if (action === "reactivate") {
      const { data, error } = await db.rpc("admin_reactivate_subscription", { p_user_id: id, p_notes: actorNote(req) });
      return error ? dbFail(error) : json(data);
    }
  }
  return fail(404, "Not found");
}

async function handle(req: NextRequest, ctx: Ctx) {
  // Unknown callers learn nothing, not even that the API exists.
  if (!authorized(req)) return fail(404, "Not found");
  const db = createAdminClient();
  if (!db) return fail(503, "Not configured");
  const { path } = await ctx.params;
  try {
    return req.method === "GET" ? await handleGet(db, req, path) : await handleWrite(db, req, path);
  } catch (e) {
    console.error("[platform]", e);
    return fail(500, "Something went wrong");
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
