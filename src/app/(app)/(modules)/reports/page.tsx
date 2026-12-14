import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getProperties } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { LinkTabs } from "@/components/ui/tabs";
import { DateFilter, FilterBar, SelectFilter } from "@/components/ui/filters";
import { ReportView, type ReportSpec } from "@/components/reports/report-view";
import { STAY_SELECT, TASK_SELECT, type StayRow, type TaskRow } from "@/lib/queries";
import { STAY_STATUS, TASK_TYPE } from "@/lib/constants";
import { addDays, dateIn, formatDate, formatDateTime, formatDuration, nights, todayIn } from "@/lib/format";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const REPORTS = [
  { key: "occupancy", label: "Occupancy" },
  { key: "arrivals", label: "Arrivals" },
  { key: "departures", label: "Departures" },
  { key: "cleaning", label: "Cleaning" },
  { key: "durations", label: "Cleaning duration" },
  { key: "room", label: "Room cleaning history" },
];

const C = { ocean: "#0b9fcc", navy: "#1b2848", violet: "#8b5cf6", amber: "#f59e0b", green: "#10b981", slate: "#94a3b8" };
const month = (d: string) => d.slice(0, 7);
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const short = (d: string) => formatDate(d, { year: undefined });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "0%");
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const report = REPORTS.some((r) => r.key === sp.report) ? sp.report! : "occupancy";
  const [props, profile] = await Promise.all([getProperties(), getProfile()]);
  const propertyId = isUuid(sp.property) ? sp.property : undefined;
  const roomId = isUuid(sp.room) ? sp.room : undefined;
  const tz = props.find((p) => p.id === propertyId)?.timezone ?? props[0]?.timezone ?? "Indian/Maldives";
  const today = todayIn(tz);
  const from = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : addDays(today, -29);
  const to = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) && sp.to >= from ? sp.to : today;
  const grouping = sp.group === "month" ? "month" : "day";
  const supabase = await createClient();
  let roomsQ = supabase.from("rooms").select("id,room_number,property_id").order("room_number");
  if (propertyId) roomsQ = roomsQ.eq("property_id", propertyId);
  const { data: roomsData } = await roomsQ;
  const rooms = (roomsData as { id: string; room_number: string; property_id: string }[]) ?? [];
  const roomName = rooms.find((r) => r.id === roomId)?.room_number;
  const filters = [props.find((p) => p.id === propertyId)?.name ?? "All properties", roomName ? `Room ${roomName}` : null, `${formatDate(from)} – ${formatDate(to)}`].filter(Boolean).join(" · ");
  const meta = { company: profile?.company_name || profile?.full_name || "", generated: formatDateTime(new Date().toISOString(), tz), filters };
  const base = `${report}-${from}-to-${to}`;

  let spec: ReportSpec;

  if (report === "occupancy") {
    const { data } = await supabase.rpc("report_occupancy", { p_start: from, p_end: to, p_property_id: propertyId ?? null, p_room_id: roomId ?? null });
    const rows = (data as { day: string; occupied: number; total_rooms: number }[]) ?? [];
    const totalNights = rows.reduce((a, r) => a + r.occupied, 0);
    const available = rows.reduce((a, r) => a + r.total_rooms, 0);
    let table: Record<string, string | number>[];
    let chart: Record<string, string | number>[];
    if (grouping === "month") {
      const m = new Map<string, { occ: number; tot: number; days: number }>();
      for (const r of rows) { const k = month(r.day); const x = m.get(k) ?? { occ: 0, tot: 0, days: 0 }; x.occ += r.occupied; x.tot += r.total_rooms; x.days++; m.set(k, x); }
      table = [...m].map(([k, x]) => ({ period: monthLabel(k), nights: x.occ, available: x.tot, rate: pct(x.occ, x.tot), avg: (x.occ / x.days).toFixed(1) }));
      chart = [...m].map(([k, x]) => ({ label: monthLabel(k), rate: x.tot ? Math.round((x.occ / x.tot) * 100) : 0 }));
    } else {
      table = rows.map((r) => ({ period: formatDate(r.day, { weekday: "short" }), nights: r.occupied, available: r.total_rooms, rate: pct(r.occupied, r.total_rooms), avg: r.occupied }));
      chart = rows.map((r) => ({ label: short(r.day), rate: r.total_rooms ? Math.round((r.occupied / r.total_rooms) * 100) : 0 }));
    }
    const peak = rows.reduce((a, r) => (r.total_rooms && r.occupied / r.total_rooms > a.v ? { v: r.occupied / r.total_rooms, d: r.day } : a), { v: 0, d: "" });
    spec = {
      title: grouping === "month" ? "Monthly room occupancy" : "Daily room occupancy", subtitle: "Occupied room-nights compared with rooms available (includes confirmed reservations)", filename: base, meta,
      summary: [
        { label: "Average occupancy", value: pct(totalNights, available) },
        { label: "Occupied room-nights", value: String(totalNights) },
        { label: "Rooms", value: String(rows[0]?.total_rooms ?? 0) },
        { label: "Peak day", value: peak.d ? `${short(peak.d)} (${Math.round(peak.v * 100)}%)` : "—" },
      ],
      chart: { type: grouping === "month" ? "bar" : "line", data: chart, xKey: "label", series: [{ key: "rate", label: "Occupancy %", color: C.ocean }], unit: "%" },
      columns: [{ key: "period", label: grouping === "month" ? "Month" : "Date" }, { key: "nights", label: "Occupied rooms", align: "right" }, { key: "available", label: "Rooms available", align: "right" }, { key: "rate", label: "Occupancy", align: "right" }, { key: "avg", label: grouping === "month" ? "Avg occupied / day" : "Rooms occupied", align: "right" }],
      rows: table,
    };
  } else if (report === "arrivals" || report === "departures") {
    const isArr = report === "arrivals";
    let q = supabase.from("stays").select(STAY_SELECT).neq("status", "cancelled");
    if (isArr) q = q.gte("arrival_date", from).lte("arrival_date", to).order("arrival_date");
    else q = q.or(`and(status.neq.checked_out,expected_checkout_date.gte.${from},expected_checkout_date.lte.${to}),and(status.eq.checked_out,actual_checkout_at.gte.${addDays(from, -1)},actual_checkout_at.lte.${addDays(to, 1)}T23:59:59Z)`).order("expected_checkout_date");
    if (propertyId) q = q.eq("property_id", propertyId);
    if (roomId) q = q.eq("room_id", roomId);
    const { data } = await q;
    let stays = (data as unknown as StayRow[]) ?? [];
    const depDate = (s: StayRow) => (s.actual_checkout_at ? dateIn(s.actual_checkout_at, s.property.timezone) : s.expected_checkout_date);
    if (!isArr) stays = stays.filter((s) => depDate(s) >= from && depDate(s) <= to);
    const key = (s: StayRow) => (isArr ? s.arrival_date : depDate(s));
    const counts = new Map<string, number>();
    for (const s of stays) { const k = grouping === "month" ? month(key(s)) : key(s); counts.set(k, (counts.get(k) ?? 0) + 1); }
    const chart = [...counts].sort().map(([k, v]) => ({ label: grouping === "month" ? monthLabel(k) : short(k), count: v }));
    spec = {
      title: isArr ? "Guest arrival report" : "Guest departure report",
      subtitle: isArr ? "Reservations arriving in the period" : "Expected and actual check-outs in the period", filename: base, meta,
      summary: isArr
        ? [
            { label: "Arrivals", value: String(stays.length) },
            { label: "Checked in", value: String(stays.filter((s) => s.checked_in_at).length) },
            { label: "No-shows", value: String(stays.filter((s) => s.status === "no_show").length) },
            { label: "Guests", value: String(stays.reduce((a, s) => a + s.number_of_guests, 0)) },
          ]
        : [
            { label: "Departures", value: String(stays.length) },
            { label: "Checked out", value: String(stays.filter((s) => s.status === "checked_out").length) },
            { label: "Still in house", value: String(stays.filter((s) => s.status === "checked_in").length) },
            { label: "Avg stay (nights)", value: avg(stays.map((s) => nights(s.arrival_date, depDate(s)))).toFixed(1) },
          ],
      chart: { type: "bar", data: chart, xKey: "label", series: [{ key: "count", label: isArr ? "Arrivals" : "Departures", color: isArr ? C.violet : C.amber }] },
      columns: [
        { key: "guest", label: "Guest" }, { key: "phone", label: "Phone" }, { key: "room", label: "Room" }, { key: "property", label: "Property" },
        { key: "arrival", label: "Arrival" }, { key: "checkin", label: "Checked in" }, { key: "expected", label: "Expected out" }, { key: "actual", label: "Actual out" }, { key: "status", label: "Status" },
      ],
      rows: stays.map((s) => ({
        guest: s.guest.full_name, phone: s.guest.phone, room: s.room.room_number, property: s.property.name,
        arrival: formatDate(s.arrival_date), checkin: formatDateTime(s.checked_in_at, s.property.timezone),
        expected: formatDate(s.expected_checkout_date), actual: formatDateTime(s.actual_checkout_at, s.property.timezone), status: STAY_STATUS[s.status].label,
      })),
    };
  } else {
    // Cleaning based reports
    let q = supabase.from("housekeeping_tasks").select(TASK_SELECT).gte("scheduled_date", report === "room" ? "1900-01-01" : from).lte("scheduled_date", to).order("scheduled_date");
    if (propertyId) q = q.eq("property_id", propertyId);
    if (roomId) q = q.eq("room_id", roomId);
    const { data } = roomId || report !== "room" ? await q : { data: [] };
    const tasks = (data as unknown as TaskRow[]) ?? [];
    const done = tasks.filter((t) => t.status === "completed");
    const durs = done.map((t) => t.duration_seconds ?? 0);

    if (report === "cleaning") {
      const g = new Map<string, { completed: number; pending: number; cancelled: number; secs: number }>();
      for (const t of tasks) {
        const k = grouping === "month" ? month(t.scheduled_date) : t.scheduled_date;
        const x = g.get(k) ?? { completed: 0, pending: 0, cancelled: 0, secs: 0 };
        if (t.status === "completed") { x.completed++; x.secs += t.duration_seconds ?? 0; } else if (t.status === "cancelled") x.cancelled++; else x.pending++;
        g.set(k, x);
      }
      const entries = [...g].sort(([a], [b]) => a.localeCompare(b));
      spec = {
        title: grouping === "month" ? "Monthly cleaning report" : "Daily cleaning report", subtitle: "Cleaning tasks by scheduled date", filename: base, meta,
        summary: [
          { label: "Tasks", value: String(tasks.length) },
          { label: "Completed", value: `${done.length} (${pct(done.length, tasks.filter((t) => t.status !== "cancelled").length)})` },
          { label: "Average duration", value: formatDuration(avg(durs)) },
          { label: "Total cleaning time", value: formatDuration(durs.reduce((a, b) => a + b, 0)) },
        ],
        chart: { type: "bar", stacked: true, data: entries.map(([k, x]) => ({ label: grouping === "month" ? monthLabel(k) : short(k), completed: x.completed, open: x.pending })), xKey: "label",
          series: [{ key: "completed", label: "Completed", color: C.green }, { key: "open", label: "Not completed", color: C.amber }] },
        columns: [{ key: "period", label: grouping === "month" ? "Month" : "Date" }, { key: "completed", label: "Completed", align: "right" }, { key: "pending", label: "Not completed", align: "right" }, { key: "cancelled", label: "Cancelled", align: "right" }, { key: "avg", label: "Avg duration", align: "right" }, { key: "total", label: "Total time", align: "right" }],
        rows: entries.map(([k, x]) => ({ period: grouping === "month" ? monthLabel(k) : formatDate(k, { weekday: "short" }), completed: x.completed, pending: x.pending, cancelled: x.cancelled, avg: formatDuration(x.completed ? x.secs / x.completed : null), total: formatDuration(x.secs) })),
      };
    } else if (report === "durations") {
      const by = (keyFn: (t: TaskRow) => string) => {
        const m = new Map<string, number[]>();
        for (const t of done) m.set(keyFn(t), [...(m.get(keyFn(t)) ?? []), t.duration_seconds ?? 0]);
        return [...m].map(([k, xs]) => ({ k, n: xs.length, avg: avg(xs), min: Math.min(...xs), max: Math.max(...xs) })).sort((a, b) => b.avg - a.avg);
      };
      const mode = sp.by === "person" ? "person" : sp.by === "type" ? "type" : "room";
      const groups = by((t) => (mode === "person" ? t.assigned_to ?? "Unassigned" : mode === "type" ? TASK_TYPE[t.task_type] : `Room ${t.room.room_number}`));
      spec = {
        title: "Cleaning duration report", subtitle: `Average actual cleaning time by ${mode}`, filename: `${base}-by-${mode}`, meta,
        summary: [
          { label: "Completed cleans", value: String(done.length) },
          { label: "Average", value: formatDuration(avg(durs)) },
          { label: "Fastest", value: formatDuration(durs.length ? Math.min(...durs) : null) },
          { label: "Longest", value: formatDuration(durs.length ? Math.max(...durs) : null) },
        ],
        chart: { type: "bar", data: groups.slice(0, 20).map((g) => ({ label: g.k, minutes: Math.round(g.avg / 6) / 10 })), xKey: "label", series: [{ key: "minutes", label: "Avg minutes", color: C.ocean }], unit: "m" },
        columns: [{ key: "group", label: mode === "person" ? "Housekeeper" : mode === "type" ? "Cleaning type" : "Room" }, { key: "n", label: "Cleans", align: "right" }, { key: "avg", label: "Average", align: "right" }, { key: "min", label: "Fastest", align: "right" }, { key: "max", label: "Longest", align: "right" }],
        rows: groups.map((g) => ({ group: g.k, n: g.n, avg: formatDuration(g.avg), min: formatDuration(g.min), max: formatDuration(g.max) })),
      };
    } else {
      spec = {
        title: roomName ? `Cleaning history · Room ${roomName}` : "Room cleaning history", subtitle: roomName ? `All cleaning tasks up to ${formatDate(to)}` : "Select a room to see its cleaning history", filename: `room-${roomName ?? "history"}-cleaning`, meta,
        summary: roomName ? [
          { label: "Total tasks", value: String(tasks.length) },
          { label: "Completed", value: String(done.length) },
          { label: "Average duration", value: formatDuration(avg(durs)) },
          { label: "Last cleaned", value: done.length ? formatDateTime(done[done.length - 1].completed_at, done[done.length - 1].property.timezone) : "—" },
        ] : [],
        columns: [{ key: "date", label: "Date" }, { key: "type", label: "Type" }, { key: "status", label: "Status" }, { key: "person", label: "Assigned" }, { key: "start", label: "Start" }, { key: "end", label: "End" }, { key: "duration", label: "Duration", align: "right" }, { key: "notes", label: "Notes" }],
        rows: [...tasks].reverse().map((t) => ({
          date: formatDate(t.scheduled_date), type: TASK_TYPE[t.task_type], status: t.status.replace("_", " "), person: t.assigned_to ?? "—",
          start: formatDateTime(t.started_at, t.property.timezone), end: formatDateTime(t.completed_at, t.property.timezone), duration: formatDuration(t.duration_seconds), notes: (t.notes ?? "").slice(0, 80),
        })),
      };
    }
  }

  const href = (k: string) => `/reports?${new URLSearchParams(Object.entries({ ...sp, report: k }).filter(([, x]) => x) as [string, string][])}`;
  return (
    <>
      <PageHeader title="Reports" description="Real data from your properties, with PDF and CSV export" />
      <LinkTabs active={report} tabs={REPORTS.map((r) => ({ ...r, href: href(r.key) }))} />
      <FilterBar>
        {report !== "room" && <DateFilter name="from" label="From" fallback={from} />}
        <DateFilter name="to" label={report === "room" ? "Up to" : "To"} fallback={to} />
        {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
        <SelectFilter name="room" allLabel={report === "room" ? "Select a room…" : "All rooms"} options={rooms.map((r) => ({ value: r.id, label: `Room ${r.room_number}` }))} />
        {["occupancy", "arrivals", "departures", "cleaning"].includes(report) && <SelectFilter name="group" allLabel="Daily" options={[{ value: "month", label: "Monthly" }]} />}
        {report === "durations" && <SelectFilter name="by" allLabel="By room" options={[{ value: "person", label: "By housekeeper" }, { value: "type", label: "By cleaning type" }]} />}
      </FilterBar>
      <ReportView spec={spec} />
    </>
  );
}
