import Link from "next/link";
import { CalendarRange, CheckCircle2, LogIn, LogOut, SprayCan } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { PriorityBadge, StayStatusBadge, TaskStatusBadge } from "@/components/ui/status";
import { CheckInButton, CheckOutButton } from "@/components/stays/stay-actions";
import { TaskActions } from "@/components/housekeeping/task-actions";
import { TASK_TYPE } from "@/lib/constants";
import { formatDuration, formatTime, relativeDay } from "@/lib/format";
import type { StayRow, TaskRow } from "@/lib/queries";
import type { Property } from "@/lib/types";

type Activity = {
  today: Map<string, string>;
  arrivals: StayRow[];
  departures: StayRow[];
  upcomingArrivals: StayRow[];
  upcomingDepartures: StayRow[];
  tasks: TaskRow[];
  completed: TaskRow[];
};

function Row({ href, title, sub, right }: { href: string; title: React.ReactNode; sub: React.ReactNode; right?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <Link href={href} className="min-w-0 hover:opacity-80">
        <p className="truncate text-sm font-medium text-navy-900">{title}</p>
        <p className="truncate text-xs text-navy-500">{sub}</p>
      </Link>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </li>
  );
}

export function ArrivalsPanel({ a, multi }: { a: Activity; multi: boolean }) {
  return (
    <Card>
      <CardHeader icon={<LogIn />} title="Expected arrivals" description="Arriving today" action={<Badge tone="violet">{a.arrivals.length}</Badge>} />
      {a.arrivals.length === 0 ? (
        <EmptyState icon={LogIn} title="No arrivals today" className="py-8" />
      ) : (
        <ul className="divide-y divide-navy-50">
          {a.arrivals.map((s) => (
            <Row key={s.id} href={`/stays/${s.id}`} title={s.guest.full_name}
              sub={`Room ${s.room.room_number}${multi ? ` · ${s.property.name}` : ""} · ${s.number_of_guests} guest${s.number_of_guests > 1 ? "s" : ""}`}
              right={s.status === "reserved" ? <CheckInButton stayId={s.id} size="sm" /> : <StayStatusBadge status={s.status} />} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DeparturesPanel({ a, multi, props }: { a: Activity; multi: boolean; props: Property[] }) {
  const auto = new Map(props.map((p) => [p.id, p.auto_create_cleaning_task]));
  return (
    <Card>
      <CardHeader icon={<LogOut />} title="Expected departures" description="Due to check out today" action={<Badge tone="amber">{a.departures.length}</Badge>} />
      {a.departures.length === 0 ? (
        <EmptyState icon={LogOut} title="No departures today" className="py-8" />
      ) : (
        <ul className="divide-y divide-navy-50">
          {a.departures.map((s) => {
            const overdue = s.status === "checked_in" && s.expected_checkout_date < (a.today.get(s.property_id) ?? "");
            return (
              <Row key={s.id} href={`/stays/${s.id}`} title={<>{s.guest.full_name} {overdue && <Badge tone="rose" className="ml-1">Overdue</Badge>}</>}
                sub={`Room ${s.room.room_number}${multi ? ` · ${s.property.name}` : ""}${s.actual_checkout_at ? ` · left ${formatTime(s.actual_checkout_at, s.property.timezone)}` : ""}`}
                right={s.status === "checked_in" ? <CheckOutButton stayId={s.id} autoCreateTask={auto.get(s.property_id) ?? true} size="sm" /> : <StayStatusBadge status={s.status} />} />
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function CleaningPanel({ a, multi }: { a: Activity; multi: boolean }) {
  return (
    <Card>
      <CardHeader icon={<SprayCan />} title="Cleaning assignments" description="Pending and in progress (including overdue)"
        action={<Link href="/housekeeping/new" className="text-sm font-medium text-ocean-700 hover:underline">New task</Link>} />
      {a.tasks.length === 0 ? (
        <EmptyState icon={SprayCan} title="No cleaning tasks waiting" description="Tasks appear here automatically when guests check out." className="py-8" />
      ) : (
        <ul className="divide-y divide-navy-50">
          {a.tasks.map((t) => {
            const overdue = t.status === "pending" && t.scheduled_date < (a.today.get(t.property_id) ?? "");
            return (
              <Row key={t.id} href={`/housekeeping/${t.id}`}
                title={<span className="flex flex-wrap items-center gap-1.5">Room {t.room.room_number} <TaskStatusBadge status={t.status} skipReason={t.skip_reason} /><PriorityBadge priority={t.priority} />{overdue && <Badge tone="rose">Overdue</Badge>}</span>}
                sub={`${TASK_TYPE[t.task_type]}${multi ? ` · ${t.property.name}` : ""} · ${t.assigned_to ? `Assigned to ${t.assigned_to}` : "Unassigned"}`}
                right={<TaskActions task={t} size="sm" compact />} />
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function CompletedPanel({ a }: { a: Activity }) {
  return (
    <Card>
      <CardHeader icon={<CheckCircle2 />} title="Recently completed" description="Latest finished cleaning tasks" />
      {a.completed.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="No completed cleaning yet" className="py-8" />
      ) : (
        <ul className="divide-y divide-navy-50">
          {a.completed.map((t) => (
            <Row key={t.id} href={`/housekeeping/${t.id}`} title={`Room ${t.room.room_number}`}
              sub={`${t.assigned_to ?? "Unassigned"} · finished ${relativeDay(t.completed_at!.slice(0, 10), a.today.get(t.property_id) ?? "").toLowerCase()} at ${formatTime(t.completed_at, t.property.timezone)}`}
              right={<Badge tone="green">{formatDuration(t.duration_seconds)}</Badge>} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export function UpcomingPanel({ a, multi }: { a: Activity; multi: boolean }) {
  const items = [
    ...a.upcomingArrivals.map((s) => ({ s, kind: "arrival" as const, date: s.arrival_date })),
    ...a.upcomingDepartures.map((s) => ({ s, kind: "departure" as const, date: s.expected_checkout_date })),
  ].sort((x, y) => x.date.localeCompare(y.date)).slice(0, 12);
  return (
    <Card>
      <CardHeader icon={<CalendarRange />} title="Upcoming schedule" description="Next 7 days"
        action={<Link href="/calendar?view=week" className="text-sm font-medium text-ocean-700 hover:underline">Calendar</Link>} />
      {items.length === 0 ? (
        <EmptyState icon={CalendarRange} title="Nothing scheduled this week" className="py-8" />
      ) : (
        <ul className="divide-y divide-navy-50">
          {items.map(({ s, kind, date }) => (
            <li key={`${kind}-${s.id}`} className="flex items-center gap-3 px-5 py-3">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${kind === "arrival" ? "bg-violet-50 text-violet-600" : "bg-amber-50 text-amber-600"}`}>
                {kind === "arrival" ? <LogIn className="size-4" /> : <LogOut className="size-4" />}
              </span>
              <Link href={`/stays/${s.id}`} className="min-w-0 flex-1 hover:opacity-80">
                <p className="truncate text-sm font-medium text-navy-900">{s.guest.full_name}</p>
                <p className="truncate text-xs text-navy-500">{kind === "arrival" ? "Arrives" : "Departs"} · Room {s.room.room_number}{multi ? ` · ${s.property.name}` : ""}</p>
              </Link>
              <span className="shrink-0 text-xs font-medium text-navy-600">{relativeDay(date, a.today.get(s.property_id) ?? date)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CleaningOverview({ pending, inProgress, completed, overdue }: { pending: number; inProgress: number; completed: number; overdue: number }) {
  const total = pending + inProgress + completed;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const seg = (n: number) => (total ? `${(n / total) * 100}%` : "0%");
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-[15px] font-semibold">Cleaning overview</h2>
          <p className="text-sm text-navy-500">Today&apos;s progress</p>
        </div>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{pct}%</p>
      </div>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-navy-100">
        <div className="bg-emerald-500 transition-all" style={{ width: seg(completed) }} />
        <div className="bg-sky-400 transition-all" style={{ width: seg(inProgress) }} />
        <div className="bg-amber-300 transition-all" style={{ width: seg(pending) }} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          { l: "Pending", v: pending, c: "bg-amber-300", href: "/housekeeping?status=pending" },
          { l: "In progress", v: inProgress, c: "bg-sky-400", href: "/housekeeping?status=in_progress" },
          { l: "Completed", v: completed, c: "bg-emerald-500", href: "/housekeeping?status=completed" },
        ].map((x) => (
          <Link key={x.l} href={x.href} className="rounded-xl bg-navy-50/60 px-2 py-2.5 hover:bg-navy-50">
            <dd className="text-xl font-semibold tabular-nums">{x.v}</dd>
            <dt className="mt-0.5 flex items-center justify-center gap-1.5 text-[11px] text-navy-500"><span className={`size-2 rounded-full ${x.c}`} />{x.l}</dt>
          </Link>
        ))}
      </dl>
      {overdue > 0 && <p className="mt-3 text-xs font-medium text-rose-600">{overdue} task{overdue > 1 ? "s" : ""} overdue from previous days</p>}
    </Card>
  );
}
