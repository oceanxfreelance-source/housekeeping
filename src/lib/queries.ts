import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { addDays, dateIn, todayIn } from "@/lib/format";
import type { HousekeepingTask, Property, Stay, TeamMember } from "@/lib/types";

export const STAY_SELECT =
  "*, guest:guests!stays_guest_id_owner_id_fkey(id,full_name,phone,email,country,vip), room:rooms!stays_room_id_owner_id_fkey(id,room_number,name,room_type,capacity), property:properties!stays_property_id_owner_id_fkey(id,name,timezone)";

export const TASK_SELECT =
  "*, room:rooms!housekeeping_tasks_room_id_owner_id_fkey(id,room_number,name,dnd,make_up_requested), property:properties!housekeeping_tasks_property_id_owner_id_fkey(id,name,timezone), stay:stays!housekeeping_tasks_stay_id_owner_id_fkey(id,guest:guests!stays_guest_id_owner_id_fkey(id,full_name,vip))";

export type StayRow = Stay & {
  guest: { id: string; full_name: string; phone: string; email: string | null; country: string | null; vip?: boolean };
  room: { id: string; room_number: string; name: string | null; room_type: string; capacity: number };
  property: { id: string; name: string; timezone: string };
};

export type TaskRow = HousekeepingTask & {
  room: { id: string; room_number: string; name: string | null; dnd?: boolean; make_up_requested?: boolean };
  property: { id: string; name: string; timezone: string };
  stay: { id: string; guest: { id: string; full_name: string; vip?: boolean } | null } | null;
};

/** Today's operational picture, evaluated per property timezone. */
export async function getDayActivity(propertyId?: string) {
  const supabase = await createClient();
  const all = await getProperties();
  const props: Property[] = propertyId ? all.filter((p) => p.id === propertyId) : all;
  const today = new Map(props.map((p) => [p.id, todayIn(p.timezone)]));
  const empty = { arrivals: [], departures: [], upcomingArrivals: [], upcomingDepartures: [], tasks: [], completed: [] };
  if (!props.length) return { ...empty, today };

  const days = [...today.values()].sort();
  const minD = days[0];
  const maxD = days[days.length - 1];
  const ids = props.map((p) => p.id);
  const isToday = (pid: string, d: string) => today.get(pid) === d;

  const [arr, dep, out, upA, upD, tasks, done] = await Promise.all([
    supabase.from("stays").select(STAY_SELECT).in("property_id", ids).in("status", ["reserved", "checked_in"])
      .gte("arrival_date", minD).lte("arrival_date", maxD).order("arrival_date"),
    supabase.from("stays").select(STAY_SELECT).in("property_id", ids).eq("status", "checked_in")
      .lte("expected_checkout_date", maxD).order("expected_checkout_date"),
    supabase.from("stays").select(STAY_SELECT).in("property_id", ids).eq("status", "checked_out")
      .gte("actual_checkout_at", `${addDays(minD, -1)}T00:00:00Z`).order("actual_checkout_at", { ascending: false }),
    supabase.from("stays").select(STAY_SELECT).in("property_id", ids).eq("status", "reserved")
      .gt("arrival_date", minD).lte("arrival_date", addDays(maxD, 7)).order("arrival_date").limit(30),
    supabase.from("stays").select(STAY_SELECT).in("property_id", ids).eq("status", "checked_in")
      .gt("expected_checkout_date", minD).lte("expected_checkout_date", addDays(maxD, 7)).order("expected_checkout_date").limit(30),
    supabase.from("housekeeping_tasks").select(TASK_SELECT).in("property_id", ids).in("status", ["pending", "in_progress"])
      .lte("scheduled_date", maxD).order("scheduled_date").order("priority", { ascending: false }),
    supabase.from("housekeeping_tasks").select(TASK_SELECT).in("property_id", ids).eq("status", "completed")
      .order("completed_at", { ascending: false }).limit(8),
  ]);

  const s = (r: { data: unknown }) => (r.data as StayRow[]) ?? [];
  const t = (r: { data: unknown }) => (r.data as TaskRow[]) ?? [];
  return {
    today,
    arrivals: s(arr).filter((x) => isToday(x.property_id, x.arrival_date)),
    departures: [
      ...s(dep).filter((x) => x.expected_checkout_date <= (today.get(x.property_id) ?? "")),
      ...s(out).filter((x) => x.actual_checkout_at && isToday(x.property_id, dateIn(x.actual_checkout_at, x.property.timezone))),
    ],
    upcomingArrivals: s(upA).filter((x) => x.arrival_date > (today.get(x.property_id) ?? "")),
    upcomingDepartures: s(upD).filter((x) => x.expected_checkout_date > (today.get(x.property_id) ?? "")),
    tasks: t(tasks).filter((x) => x.scheduled_date <= (today.get(x.property_id) ?? "")),
    completed: t(done),
  };
}

/** Options for stay / task forms. */
export async function getFormOptions() {
  const supabase = await createClient();
  const [props, { data: rooms }, { data: guests }, { data: stays }] = await Promise.all([
    getProperties(),
    supabase.from("room_overview").select("id,room_number,name,property_id,capacity,status").order("room_number"),
    supabase.from("guests").select("id,full_name,phone").order("full_name").limit(2000),
    supabase.from("stays").select("id,room_id,arrival_date,expected_checkout_date,status,guest:guests!stays_guest_id_owner_id_fkey(full_name)")
      .in("status", ["reserved", "checked_in", "checked_out"]).order("arrival_date", { ascending: false }).limit(500),
  ]);
  return {
    properties: props.map((p) => ({ id: p.id, name: p.name, today: todayIn(p.timezone) })),
    rooms: (rooms as { id: string; room_number: string; name: string | null; property_id: string; capacity: number; status: string }[]) ?? [],
    guests: (guests as { id: string; full_name: string; phone: string }[]) ?? [],
    stays: ((stays as unknown as { id: string; room_id: string; arrival_date: string; expected_checkout_date: string; status: string; guest: { full_name: string } }[]) ?? [])
      .map((s) => ({ id: s.id, room_id: s.room_id, label: `${s.guest.full_name} · ${s.arrival_date} → ${s.expected_checkout_date} (${s.status.replace("_", " ")})` })),
  };
}

/** The signed-in owner's team (RLS limits this to their own staff). */
export const getTeam = cache(async (): Promise<TeamMember[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("team_members").select("*").order("active", { ascending: false }).order("display_name");
  return (data as TeamMember[]) ?? [];
});
