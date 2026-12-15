import type { Metadata } from "next";
import Link from "next/link";
import { RoomFlags } from "@/components/rooms/room-flags";
import { Plus, SprayCan } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/tabs";
import { DateFilter, FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { PriorityBadge, TaskStatusBadge } from "@/components/ui/status";
import { TaskActions } from "@/components/housekeeping/task-actions";
import { OwnerSwipeCard } from "@/components/housekeeping/owner-swipe-card";
import { SkipToggle } from "@/components/housekeeping/swipe-skip";
import { TASK_SELECT, type TaskRow } from "@/lib/queries";
import { TASK_TYPE } from "@/lib/constants";
import { InspectionBadge } from "@/components/inspections/inspection-view";
import type { InspectionStatus } from "@/lib/inspections";
import { formatDuration, formatTime, relativeDay, todayIn } from "@/lib/format";
import { isUuid, searchTerm } from "@/lib/utils";

export const metadata: Metadata = { title: "Housekeeping" };

const TABS = [
  { key: "open", label: "To do" },
  { key: "pending", label: "Pending" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = TABS.some((t) => t.key === sp.status) ? sp.status! : "open";
  const props = await getProperties();
  const today = new Map(props.map((p) => [p.id, todayIn(p.timezone)]));
  const supabase = await createClient();
  let q = supabase.from("housekeeping_tasks").select(TASK_SELECT).limit(300);
  if (status === "open") q = q.in("status", ["pending", "in_progress"]);
  else if (status !== "all") q = q.eq("status", status);
  if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  if (isUuid(sp.room)) q = q.eq("room_id", sp.room);
  if (sp.priority) q = q.eq("priority", sp.priority);
  if (sp.from) q = q.gte("scheduled_date", sp.from);
  if (sp.to) q = q.lte("scheduled_date", sp.to);
  const term = sp.q ? searchTerm(sp.q) : "";
  if (term) q = q.ilike("assigned_to", `%${term}%`);
  q = status === "completed" ? q.order("completed_at", { ascending: false }) : q.order("scheduled_date", { ascending: status === "open" || status === "pending" }).order("priority", { ascending: false });
  const { data } = await q;
  const tasks = (data as unknown as TaskRow[]) ?? [];
  const doneIds = tasks.filter((t) => t.status === "completed").map((t) => t.id);
  const roomIds = [...new Set(tasks.map((t) => t.room_id))];
  const [{ data: roomsData }, { data: inspData }, { data: guestData }] = await Promise.all([
    supabase.from("rooms").select("id,room_number").order("room_number"),
    doneIds.length ? supabase.from("task_inspections").select("task_id,status,created_at").in("task_id", doneIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    roomIds.length ? supabase.from("room_overview").select("id,current_guest_name,next_guest_name,next_arrival_date,local_today").in("id", roomIds) : Promise.resolve({ data: [] }),
  ]);
  const inspection = new Map<string, InspectionStatus>();
  for (const i of (inspData as { task_id: string; status: InspectionStatus }[]) ?? []) if (!inspection.has(i.task_id)) inspection.set(i.task_id, i.status);
  type G = { id: string; current_guest_name: string | null; next_guest_name: string | null; next_arrival_date: string | null; local_today: string };
  const guest = new Map(((guestData as G[]) ?? []).map((g) => [g.id, {
    current: g.current_guest_name,
    arriving: g.next_arrival_date && g.next_arrival_date <= g.local_today ? g.next_guest_name : null,
  }]));
  const href = (k: string) => `/housekeeping?${new URLSearchParams(Object.entries({ ...sp, status: k }).filter(([, x]) => x) as [string, string][])}`;
  const multi = props.length > 1;

  return (
    <>
      <PageHeader title="Housekeeping" description="Cleaning tasks with real start and finish times"
        actions={<ButtonLink href="/housekeeping/new"><Plus /> New cleaning task</ButtonLink>} />
      <LinkTabs active={status} tabs={TABS.map((t) => ({ ...t, href: href(t.key) }))} />
      <FilterBar>
        <SearchFilter placeholder="Search assigned person…" />
        {multi && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
        <SelectFilter name="room" allLabel="All rooms" options={((roomsData as { id: string; room_number: string }[]) ?? []).map((r) => ({ value: r.id, label: `Room ${r.room_number}` }))} />
        <SelectFilter name="priority" allLabel="Any priority" options={[{ value: "urgent", label: "Urgent" }, { value: "high", label: "High" }, { value: "normal", label: "Normal" }, { value: "low", label: "Low" }]} />
        <DateFilter name="from" label="From" />
        <DateFilter name="to" label="To" />
      </FilterBar>
      {tasks.length === 0 ? (
        <Card><EmptyState icon={SprayCan} title="No cleaning tasks here" description="Tasks are created automatically at check-out, or you can create one any time." action={<ButtonLink href="/housekeeping/new"><Plus /> New cleaning task</ButtonLink>} /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {tasks.map((t) => {
            const td = today.get(t.property_id) ?? t.scheduled_date;
            const overdue = t.status === "pending" && t.scheduled_date < td;
            return (
              <OwnerSwipeCard key={t.id} taskId={t.id} enabled={t.status === "pending" || t.status === "in_progress"}>
              <Card className="flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/housekeeping/${t.id}`} className="min-w-0 hover:opacity-80">
                    <p className="text-lg font-semibold text-navy-950">Room {t.room.room_number}</p>
                    {(t.status === "pending" || t.status === "in_progress") && <RoomFlags className="mt-1" dnd={t.room.dnd} makeUp={t.room.make_up_requested} vip={t.stay?.guest?.vip} />}
                    <p className="truncate text-xs text-navy-500">{TASK_TYPE[t.task_type]}{multi ? ` · ${t.property.name}` : ""}</p>
                    <GuestNames stay={t.stay?.guest?.full_name} live={t.status === "completed" || t.status === "cancelled" ? undefined : guest.get(t.room_id)} />
                  </Link>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5"><PriorityBadge priority={t.priority} /><TaskStatusBadge status={t.status} skipReason={t.skip_reason} />{t.status === "completed" && <InspectionBadge status={inspection.get(t.id)} />}</div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-600">
                  <span className={overdue ? "font-semibold text-rose-600" : undefined}>{relativeDay(t.scheduled_date, td)}{overdue && " · overdue"}</span>
                  <span>{t.assigned_to ? `👤 ${t.assigned_to}` : <span className="text-navy-400">Unassigned</span>}</span>
                  {t.started_at && <span>Started {formatTime(t.started_at, t.property.timezone)}</span>}
                  {t.completed_at && <span>Finished {formatTime(t.completed_at, t.property.timezone)}</span>}
                  {t.duration_seconds != null && <Badge tone="green">{formatDuration(t.duration_seconds)}</Badge>}
                </div>
                {t.notes && <p className="mt-2 line-clamp-2 text-xs text-navy-500">{t.notes}</p>}
                {(t.status === "pending" || t.status === "in_progress") && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-navy-50 pt-3">
                    <TaskActions task={t} size="sm" compact />
                    <SkipToggle />
                  </div>
                )}
                {t.status === "cancelled" && t.skip_reason && (
                  <div className="mt-4 border-t border-navy-50 pt-3"><TaskActions task={t} size="sm" /></div>
                )}
              </Card>
              </OwnerSwipeCard>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Guest names on a cleaning card: who is in the room now and who arrives today. */
function GuestNames({ stay, live }: { stay?: string | null; live?: { current: string | null; arriving: string | null } }) {
  const current = live?.current ?? stay;
  const arriving = live?.arriving && live.arriving !== current ? live.arriving : null;
  if (!current && !arriving) return null;
  return (
    <p className="truncate text-xs text-navy-700">
      {current && <>👤 {current}</>}
      {current && arriving && " · "}
      {arriving && <span className="text-emerald-700">→ Arriving: {arriving}</span>}
    </p>
  );
}
