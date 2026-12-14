import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { FilterBar, SelectFilter } from "@/components/ui/filters";
import { CalendarView } from "@/components/calendar/calendar-view";
import type { CalEvent } from "@/components/calendar/types";
import { STAY_SELECT, TASK_SELECT, type StayRow, type TaskRow } from "@/lib/queries";
import { STAY_STATUS, TASK_STATUS, TASK_TYPE } from "@/lib/constants";
import { addDays, dateIn, formatDate, formatDuration, formatTime, todayIn } from "@/lib/format";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const props = await getProperties();
  const propertyId = isUuid(sp.property) ? sp.property : undefined;
  const tz = props.find((p) => p.id === propertyId)?.timezone ?? props[0]?.timezone ?? "Indian/Maldives";
  const today = todayIn(tz);
  const view = sp.view === "day" || sp.view === "week" ? sp.view : "month";
  const anchor = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  // Range covering the visible grid (with margin)
  const from = addDays(`${anchor.slice(0, 7)}-01`, -8);
  const to = addDays(`${anchor.slice(0, 7)}-01`, 45);
  const rangeFrom = view === "month" ? from : addDays(anchor, -8);
  const rangeTo = view === "month" ? to : addDays(anchor, 8);

  const supabase = await createClient();
  let sq = supabase.from("stays").select(STAY_SELECT).in("status", ["reserved", "checked_in", "checked_out"])
    .lte("arrival_date", rangeTo).gte("expected_checkout_date", rangeFrom);
  let tq = supabase.from("housekeeping_tasks").select(TASK_SELECT).neq("status", "cancelled").gte("scheduled_date", rangeFrom).lte("scheduled_date", rangeTo);
  if (propertyId) { sq = sq.eq("property_id", propertyId); tq = tq.eq("property_id", propertyId); }
  const [{ data: staysData }, { data: tasksData }] = await Promise.all([sq, tq]);
  const stays = (staysData as unknown as StayRow[]) ?? [];
  const tasks = (tasksData as unknown as TaskRow[]) ?? [];
  const multi = props.length > 1 && !propertyId;
  const where = (s: { room: { room_number: string }; property: { name: string } }) => `Room ${s.room.room_number}${multi ? ` · ${s.property.name}` : ""}`;

  const events: CalEvent[] = [];
  for (const s of stays) {
    const ptz = s.property.timezone;
    const base = [
      { label: "Guest", value: s.guest.full_name },
      { label: "Room", value: `${s.room.room_number} · ${s.property.name}` },
      { label: "Status", value: STAY_STATUS[s.status].label },
      { label: "Arrival", value: formatDate(s.arrival_date) },
      { label: "Expected check-out", value: formatDate(s.expected_checkout_date) },
      { label: "Guests", value: String(s.number_of_guests) },
    ];
    const common = { href: `/stays/${s.id}`, editHref: s.status !== "checked_out" ? `/stays/${s.id}/edit` : undefined, details: base, status: s.status };
    if (s.status === "reserved") events.push({ ...common, id: s.id, type: "arrival", date: s.arrival_date, title: s.guest.full_name, subtitle: where(s) });
    if (s.status !== "checked_out") events.push({ ...common, id: s.id, type: "departure", date: s.expected_checkout_date, title: s.guest.full_name, subtitle: where(s) });
    if (s.checked_in_at) events.push({ ...common, id: s.id, type: "checkin", date: dateIn(s.checked_in_at, ptz), time: formatTime(s.checked_in_at, ptz), title: s.guest.full_name, subtitle: where(s) });
    if (s.actual_checkout_at) events.push({ ...common, id: s.id, type: "checkout", date: dateIn(s.actual_checkout_at, ptz), time: formatTime(s.actual_checkout_at, ptz), title: s.guest.full_name, subtitle: where(s) });
  }
  for (const t of tasks) {
    const ptz = t.property.timezone;
    events.push({
      id: t.id, type: "cleaning", date: t.scheduled_date, status: t.status,
      title: `Room ${t.room.room_number}${t.assigned_to ? ` · ${t.assigned_to}` : ""}`,
      subtitle: `${TASK_TYPE[t.task_type]} · ${TASK_STATUS[t.status].label}${multi ? ` · ${t.property.name}` : ""}`,
      href: `/housekeeping/${t.id}`, editHref: t.status !== "completed" ? `/housekeeping/${t.id}/edit` : undefined,
      details: [
        { label: "Room", value: `${t.room.room_number} · ${t.property.name}` },
        { label: "Type", value: TASK_TYPE[t.task_type] },
        { label: "Status", value: TASK_STATUS[t.status].label },
        { label: "Assigned", value: t.assigned_to ?? "Unassigned" },
        ...(t.started_at ? [{ label: "Started", value: formatTime(t.started_at, ptz) }] : []),
        ...(t.completed_at ? [{ label: "Finished", value: `${formatTime(t.completed_at, ptz)} (${formatDuration(t.duration_seconds)})` }] : []),
        ...(t.stay?.guest ? [{ label: "Guest", value: t.stay.guest.full_name }] : []),
      ],
    });
  }
  const qs = propertyId ? `&property=${propertyId}` : "";

  return (
    <>
      <PageHeader title="Calendar" description="Arrivals, departures, check-ins, check-outs and cleaning schedules"
        actions={props.length > 1 && <FilterBar><SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} /></FilterBar>} />
      <CalendarView view={view} anchor={anchor} today={today} events={events} qs={qs} />
    </>
  );
}
