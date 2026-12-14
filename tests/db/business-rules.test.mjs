// Integration tests for the database layer (RLS + business rules).
// Runs against a Supabase project (local or staging — never production):
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:db
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anonKey || !serviceKey) {
  console.error("SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}

const service = createClient(url, serviceKey, { auth: { persistSession: false } });
const stamp = Date.now();
const users = {};

async function makeUser(label) {
  const email = `test-${label}-${stamp}@example.com`;
  const password = "Test-password-123";
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${label}` },
  });
  if (error) throw error;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  return { id: data.user.id, email, client };
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Indian/Maldives" });
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const ok = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

let A; // primary user
let B; // second user (isolation)
let property, room1, room2, guest;

before(async () => {
  A = users.a = await makeUser("a");
  B = users.b = await makeUser("b");
  property = ok(await A.client.from("properties").insert({ name: "Test Villa", timezone: "Indian/Maldives" }).select().single());
  room1 = ok(await A.client.from("rooms").insert({ property_id: property.id, room_number: "101" }).select().single());
  room2 = ok(await A.client.from("rooms").insert({ property_id: property.id, room_number: "102" }).select().single());
  guest = ok(await A.client.from("guests").insert({ full_name: "Aisha Ibrahim", phone: "+960 7771234" }).select().single());
});

after(async () => {
  for (const u of Object.values(users)) await service.auth.admin.deleteUser(u.id);
});

test("signup creates profile and trial subscription", async () => {
  const profile = ok(await A.client.from("profiles").select("*").single());
  assert.equal(profile.email, A.email);
  assert.equal(profile.role, "user");
  const [sub] = ok(await A.client.rpc("my_subscription"));
  assert.equal(sub.effective_status, "trialing");
  assert.equal(sub.has_access, true);
});

test("users cannot read or reference each other's data", async () => {
  const rows = ok(await B.client.from("properties").select("*"));
  assert.equal(rows.length, 0);
  const rooms = ok(await B.client.from("room_overview").select("*"));
  assert.equal(rooms.length, 0);
  // B cannot attach a room to A's property even knowing its id
  const { error } = await B.client.from("rooms").insert({ property_id: property.id, room_number: "999" });
  assert.ok(error, "expected foreign key / RLS failure");
  // B cannot update A's room
  const upd = ok(await B.client.from("rooms").update({ name: "hacked" }).eq("id", room1.id).select());
  assert.equal(upd.length, 0);
  // B cannot run workflows on A's records
  const { error: e3 } = await B.client.rpc("override_room_status", { p_room_id: room1.id, p_status: "clean", p_reason: "x" });
  assert.match(e3.message, /not found/i);
});

test("users cannot escalate role or edit subscriptions", async () => {
  const { error } = await A.client.from("profiles").update({ role: "admin" }).eq("id", A.id);
  assert.ok(error);
  const { error: e2 } = await A.client.from("subscriptions").update({ status: "active" }).eq("user_id", A.id);
  assert.ok(e2);
  const { error: e3 } = await A.client.rpc("admin_overview");
  assert.match(e3.message, /administrator/i);
  const { error: e4 } = await A.client.rpc("admin_activate_subscription", { p_user_id: A.id, p_cycle: "annual" });
  assert.match(e4.message, /administrator/i);
});

test("anonymous visitors cannot read data", async () => {
  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await anon.from("properties").select("*");
  assert.ok(error || data.length === 0);
});

test("duplicate room numbers are rejected per property", async () => {
  const { error } = await A.client.from("rooms").insert({ property_id: property.id, room_number: " 101 " });
  assert.ok(error);
});

let stay;
test("overlapping stays in the same room are rejected", async () => {
  stay = ok(
    await A.client
      .from("stays")
      .insert({
        property_id: property.id, room_id: room1.id, guest_id: guest.id,
        arrival_date: today(), expected_checkout_date: addDays(today(), 3),
      })
      .select()
      .single(),
  );
  const { error } = await A.client.from("stays").insert({
    property_id: property.id, room_id: room1.id, guest_id: guest.id,
    arrival_date: addDays(today(), 2), expected_checkout_date: addDays(today(), 5),
  });
  assert.match(error.message, /stays_no_overlap|conflicting key/);
  // back-to-back stays (checkout day == arrival day) are fine
  const back = ok(
    await A.client.from("stays").insert({
      property_id: property.id, room_id: room1.id, guest_id: guest.id,
      arrival_date: addDays(today(), 3), expected_checkout_date: addDays(today(), 4),
    }).select().single(),
  );
  ok(await A.client.from("stays").update({ status: "cancelled" }).eq("id", back.id));
  // room/property mismatch is rejected
  const p2 = ok(await A.client.from("properties").insert({ name: "Other" }).select().single());
  const { error: e2 } = await A.client.from("stays").insert({
    property_id: p2.id, room_id: room2.id, guest_id: guest.id,
    arrival_date: today(), expected_checkout_date: addDays(today(), 1),
  });
  assert.ok(e2);
});

test("check-in requires a clean room unless overridden", async () => {
  ok(await A.client.rpc("override_room_status", { p_room_id: room1.id, p_status: "dirty", p_reason: "Test" }));
  const { error } = await A.client.rpc("check_in_stay", { p_stay_id: stay.id });
  assert.match(error.message, /not been cleaned/);
  ok(await A.client.rpc("override_room_status", { p_room_id: room1.id, p_status: "clean", p_reason: "Inspected" }));
  const s = ok(await A.client.rpc("check_in_stay", { p_stay_id: stay.id }));
  assert.equal(s.status, "checked_in");
  assert.ok(s.checked_in_at);
  const [ro] = ok(await A.client.from("room_overview").select("status,current_guest_name").eq("id", room1.id));
  assert.equal(ro.status, "occupied");
  assert.equal(ro.current_guest_name, "Aisha Ibrahim");
});

test("changing expected departure keeps actual checkout separate and moves schedules", async () => {
  const newDate = addDays(today(), 2);
  const task = ok(await A.client.from("housekeeping_tasks").insert({
    property_id: property.id, room_id: room1.id, stay_id: stay.id, task_type: "checkout",
    scheduled_date: stay.expected_checkout_date,
  }).select().single());
  const s = ok(await A.client.from("stays").update({ expected_checkout_date: newDate }).eq("id", stay.id).select().single());
  assert.equal(s.expected_checkout_date, newDate);
  assert.equal(s.actual_checkout_at, null);
  const t = ok(await A.client.from("housekeeping_tasks").select("scheduled_date").eq("id", task.id).single());
  assert.equal(t.scheduled_date, newDate);
  ok(await A.client.rpc("cancel_cleaning", { p_task_id: task.id }));
});

let checkoutTask;
test("check-out keeps history, marks room dirty and creates a cleaning task", async () => {
  const taskId = ok(await A.client.rpc("check_out_stay", { p_stay_id: stay.id, p_assigned_to: "Mariyam" }));
  assert.ok(taskId);
  const s = ok(await A.client.from("stays").select("*").eq("id", stay.id).single());
  assert.equal(s.status, "checked_out");
  assert.ok(s.actual_checkout_at);
  assert.ok(ok(await A.client.from("guests").select("id").eq("id", guest.id)).length === 1);
  const [ro] = ok(await A.client.from("room_overview").select("status").eq("id", room1.id));
  assert.equal(ro.status, "cleaning_required");
  checkoutTask = ok(await A.client.from("housekeeping_tasks").select("*").eq("id", taskId).single());
  assert.equal(checkoutTask.status, "pending");
  assert.equal(checkoutTask.assigned_to, "Mariyam");
  const notes = ok(await A.client.from("notifications").select("type").eq("type", "cleaning_required"));
  assert.equal(notes.length, 1);
});

test("guest with stay history cannot be deleted", async () => {
  const { error } = await A.client.from("guests").delete().eq("id", guest.id);
  assert.ok(error);
});

test("cleaning cannot complete before it starts; timestamps come from the server", async () => {
  const { error } = await A.client.rpc("complete_cleaning", { p_task_id: checkoutTask.id });
  assert.match(error.message, /must be started/);
  const { error: e2 } = await A.client.from("housekeeping_tasks").update({ status: "completed" }).eq("id", checkoutTask.id);
  assert.match(e2.message, /before it has been started/);
  // client-supplied timestamps are ignored
  ok(await A.client.from("housekeeping_tasks").update({ started_at: "2000-01-01T00:00:00Z" }).eq("id", checkoutTask.id));
  const t0 = ok(await A.client.from("housekeeping_tasks").select("started_at").eq("id", checkoutTask.id).single());
  assert.equal(t0.started_at, null);

  const started = ok(await A.client.rpc("start_cleaning", { p_task_id: checkoutTask.id }));
  assert.equal(started.status, "in_progress");
  assert.ok(started.started_at);
  const [ro] = ok(await A.client.from("room_overview").select("status").eq("id", room1.id));
  assert.equal(ro.status, "cleaning_in_progress");
  // A room under cleaning cannot be manually forced available
  const { error: e3 } = await A.client.rpc("override_room_status", { p_room_id: room1.id, p_status: "clean", p_reason: "x" });
  assert.ok(e3);

  await new Promise((r) => setTimeout(r, 1100));
  const done = ok(await A.client.rpc("complete_cleaning", { p_task_id: checkoutTask.id, p_notes: "Linen changed" }));
  assert.equal(done.status, "completed");
  assert.ok(done.duration_seconds >= 1);
  assert.match(done.notes, /Linen changed/);
  const [ro2] = ok(await A.client.from("room_overview").select("status,housekeeping_status").eq("id", room1.id));
  assert.equal(ro2.status, "cleaned");
  assert.equal(ro2.housekeeping_status, "cleaned");
  // completed tasks are immutable
  const { error: e4 } = await A.client.from("housekeeping_tasks").update({ status: "pending" }).eq("id", checkoutTask.id);
  assert.ok(e4);
});

test("activity history records room and housekeeping changes", async () => {
  const log = ok(await A.client.from("activity_log").select("action").eq("room_id", room1.id));
  const actions = new Set(log.map((l) => l.action));
  for (const a of ["room_created", "stay_created", "checked_in", "departure_changed", "checked_out", "cleaning_started", "cleaning_completed", "status_override"]) {
    assert.ok(actions.has(a), `missing activity ${a}`);
  }
  const { error } = await A.client.from("activity_log").delete().eq("room_id", room1.id).select();
  assert.ok(error || true);
  const after = ok(await A.client.from("activity_log").select("id").eq("room_id", room1.id));
  assert.equal(after.length, log.length);
});

test("dashboard summary counts real records", async () => {
  const s = ok(await A.client.rpc("dashboard_summary", { p_property_id: property.id }));
  assert.equal(s.total_rooms, 2);
  assert.equal(s.occupied_rooms, 0);
  assert.equal(s.cleaning_completed_today, 1);
  assert.equal(s.departures_today, 1);
  const sb = ok(await B.client.rpc("dashboard_summary", {}));
  assert.equal(sb.total_rooms, 0);
});

test("occupancy report", async () => {
  const rows = ok(await A.client.rpc("report_occupancy", { p_start: today(), p_end: addDays(today(), 2), p_property_id: property.id }));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].total_rooms, 2);
  assert.equal(rows[0].occupied, 1);
});

test("notifications are generated once (deduplicated)", async () => {
  ok(await A.client.from("stays").insert({
    property_id: property.id, room_id: room2.id, guest_id: guest.id,
    arrival_date: today(), expected_checkout_date: addDays(today(), 2),
  }));
  const n1 = ok(await A.client.rpc("generate_notifications", { p_force: true }));
  assert.ok(n1 >= 1);
  const n2 = ok(await A.client.rpc("generate_notifications", { p_force: true }));
  assert.equal(n2, 0);
  ok(await A.client.from("profiles").update({ notify_arrivals: false }).eq("id", A.id));
});

test("payment submission and admin verification", async () => {
  const pay = ok(await A.client.from("payment_submissions").insert({
    billing_cycle: "monthly", amount: 149, transfer_reference: "BML-12345", paid_on: today(), status: "verified",
  }).select().single());
  assert.equal(pay.status, "submitted", "client cannot self-verify");
  const { error } = await A.client.from("payment_submissions").update({ status: "verified" }).eq("id", pay.id);
  assert.ok(error);

  // promote B to admin through the service role (as the README describes)
  ok(await service.from("profiles").update({ role: "admin" }).eq("id", B.id));
  const ov = ok(await B.client.rpc("admin_overview"));
  assert.ok(ov.pending_payments >= 1);
  // admin RLS does not leak other customers' operational data
  assert.equal(ok(await B.client.from("rooms").select("id")).length, 0);
  const { error: e2 } = await B.client.rpc("admin_review_payment", { p_payment_id: pay.id, p_approve: false });
  assert.match(e2.message, /reason/);
  ok(await B.client.rpc("admin_review_payment", { p_payment_id: pay.id, p_approve: true, p_notes: "Matched bank statement" }));
  const [sub] = ok(await A.client.rpc("my_subscription"));
  assert.equal(sub.effective_status, "active");
  assert.equal(sub.billing_cycle, "monthly");
  const hist = ok(await A.client.from("subscription_records").select("action"));
  assert.ok(hist.some((h) => h.action === "payment_verified"));
  assert.ok(hist.some((h) => h.action === "activated"));

  ok(await B.client.rpc("admin_suspend_subscription", { p_user_id: A.id, p_reason: "Test" }));
  const [s2] = ok(await A.client.rpc("my_subscription"));
  assert.equal(s2.has_access, false);
  ok(await B.client.rpc("admin_reactivate_subscription", { p_user_id: A.id }));
  ok(await B.client.rpc("admin_extend_subscription", { p_user_id: A.id, p_days: 10 }));
  const [s3] = ok(await A.client.rpc("my_subscription"));
  assert.equal(s3.effective_status, "active");
});

test("OceanX Admin (service role) can use admin functions; customers and visitors cannot", async () => {
  const ov = ok(await service.rpc("admin_overview"));
  assert.ok(typeof ov.total_users === "number");
  const list = ok(await service.rpc("admin_list_users", { p_search: A.email }));
  assert.equal(list.length, 1);
  ok(await service.rpc("admin_extend_subscription", { p_user_id: A.id, p_days: 1, p_notes: "[OceanX Admin: test]" }));
  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error } = await anon.rpc("admin_overview");
  assert.ok(error, "visitor must be refused");
  const { error: e2 } = await A.client.rpc("admin_list_users", {});
  assert.ok(e2, "customer must be refused");
});
