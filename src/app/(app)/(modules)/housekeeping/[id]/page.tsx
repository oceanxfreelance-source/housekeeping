import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, DescriptionList } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { ActionButton } from "@/components/ui/action-button";
import { PriorityBadge, TaskStatusBadge } from "@/components/ui/status";
import { TaskActions } from "@/components/housekeeping/task-actions";
import { LiveTimer } from "@/components/housekeeping/live-timer";
import { NoteForm } from "@/components/housekeeping/note-form";
import { ActivityList } from "@/components/rooms/activity-list";
import { deleteTask } from "@/lib/actions/housekeeping";
import { TASK_SELECT, type TaskRow } from "@/lib/queries";
import { TASK_TYPE } from "@/lib/constants";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import type { ActivityEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Cleaning task" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("housekeeping_tasks").select(TASK_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const t = data as unknown as TaskRow;
  const { data: activity } = await supabase.from("activity_log").select("*").eq("entity_type", "task").eq("entity_id", id).order("created_at", { ascending: false });
  const tz = t.property.timezone;

  return (
    <>
      <PageHeader
        back={<BackLink href="/housekeeping">Housekeeping</BackLink>}
        title={<span className="flex flex-wrap items-center gap-3">Room {t.room.room_number}<TaskStatusBadge status={t.status} skipReason={t.skip_reason} /><PriorityBadge priority={t.priority} /></span>}
        description={`${TASK_TYPE[t.task_type]} · ${t.property.name} · ${formatDate(t.scheduled_date, { weekday: "long" })}`}
        actions={
          <>
            {t.status !== "completed" && <ButtonLink href={`/housekeeping/${id}/edit`} variant="secondary"><Pencil /> Edit</ButtonLink>}
            {(t.status === "pending" || t.status === "cancelled") && (
              <ActionButton variant="outline-danger" action={deleteTask.bind(null, id)} confirm={{ title: "Delete this task?", confirmLabel: "Delete", danger: true }}><Trash2 /> Delete</ActionButton>
            )}
          </>
        }
      />
      {(t.status === "pending" || t.status === "in_progress" || t.status === "cancelled") && (
        <Card className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {t.status === "in_progress" && t.started_at ? (
              <>
                <p className="text-xs font-semibold tracking-wide text-sky-600 uppercase">Cleaning in progress</p>
                <LiveTimer since={t.started_at} className="text-4xl font-semibold tracking-tight text-navy-950 tabular-nums" />
                <p className="text-sm text-navy-500">Started at {formatDateTime(t.started_at, tz)}</p>
              </>
            ) : t.status === "pending" ? (
              <p className="text-sm text-navy-600">Tap <strong>Start cleaning</strong> when work begins. The exact start time is recorded automatically.</p>
            ) : t.skip_reason === "refused" ? (
              <p className="text-sm text-navy-600"><strong className="text-rose-700">Guest refused service.</strong> Logged as not done{t.skipped_at ? ` at ${formatDateTime(t.skipped_at, tz)}` : ""}. Reopen it if the guest asks for service later.</p>
            ) : t.skip_reason === "dnd" ? (
              <p className="text-sm text-navy-600"><strong className="text-violet-700">Do Not Disturb.</strong> Service skipped{t.skipped_at ? ` at ${formatDateTime(t.skipped_at, tz)}` : ""}. Reopen it once the guest is ready.</p>
            ) : <p className="text-sm text-navy-600">This task was cancelled.</p>}
          </div>
          <TaskActions task={t} />
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Task details" />
            <CardBody>
              <DescriptionList items={[
                { label: "Property", value: t.property.name },
                { label: "Room", value: <Link className="text-ocean-700 hover:underline" href={`/rooms/${t.room.id}`}>{t.room.room_number}{t.room.name ? ` · ${t.room.name}` : ""}</Link> },
                { label: "Related guest", value: t.stay?.guest ? <Link className="text-ocean-700 hover:underline" href={`/stays/${t.stay.id}`}>{t.stay.guest.full_name}</Link> : "—" },
                { label: "Cleaning date", value: formatDate(t.scheduled_date) },
                { label: "Assigned person", value: t.assigned_to ?? "Unassigned" },
                { label: "Priority", value: t.priority[0].toUpperCase() + t.priority.slice(1) },
                { label: "Start time", value: formatDateTime(t.started_at, tz) },
                { label: "End time", value: formatDateTime(t.completed_at, tz) },
                { label: "Total cleaning duration", value: <span className="font-semibold">{formatDuration(t.duration_seconds)}</span> },
                { label: "Created", value: formatDateTime(t.created_at, tz) },
              ]} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Cleaning notes" />
            <CardBody>
              <p className="text-sm whitespace-pre-line text-navy-700">{t.notes || "No notes yet."}</p>
              <NoteForm taskId={id} />
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader title="History" />
          <ActivityList items={(activity as ActivityEntry[]) ?? []} tz={tz} />
        </Card>
      </div>
    </>
  );
}
