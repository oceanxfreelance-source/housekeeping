import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck, Pencil, Trash2, Wrench } from "lucide-react";
import { DialogButton } from "@/components/ui/dialog-button";
import { FixForm, InspectForm } from "@/components/inspections/inspection-forms";
import { InspectionBadge, InspectionEntry } from "@/components/inspections/inspection-view";
import { signInspectionPhotos } from "@/lib/inspection-photos";
import type { TaskInspection } from "@/lib/inspections";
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
  const { data: inspData } = await supabase.from("task_inspections").select("*").eq("task_id", id).order("created_at", { ascending: false });
  const inspections = (inspData as TaskInspection[]) ?? [];
  const latest = inspections[0];
  const urls = await signInspectionPhotos(supabase, inspections.flatMap((i) => [...i.photo_paths, i.fix_photo_path]));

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
          {t.status === "completed" && (
            <Card>
              <CardHeader title={<span className="flex items-center gap-2">Inspection<InspectionBadge status={latest?.status} /></span>}
                action={
                  <div className="flex flex-wrap gap-2">
                    {latest?.status === "needs_fix" && (
                      <DialogButton title={`Room ${t.room.room_number} fixed`} description="Close the follow-up if the fix is done." size="sm"
                        label={<><Wrench />Mark fixed</>} variant="secondary" buttonSize="sm">
                        <FixForm id={latest.id} taskId={id} />
                      </DialogButton>
                    )}
                    <DialogButton title={`Inspect room ${t.room.room_number}`} description="Pass it, or send it back to the attendant with photos." size="sm"
                      label={<><ClipboardCheck />{latest ? "Inspect again" : "Inspect room"}</>} variant={latest?.status === "passed" ? "secondary" : "primary"} buttonSize="sm">
                      <InspectForm taskId={id} roomNumber={t.room.room_number} attendant={t.assigned_user_id ? t.assigned_to : null} />
                    </DialogButton>
                  </div>
                } />
              <CardBody>
                {inspections.length === 0 ? (
                  <p className="text-sm text-navy-500">Not inspected yet. A supervisor can inspect from the staff app, or you can do it here. If something needs fixing, the room attendant gets your notes and photos on their phone.</p>
                ) : (
                  <ol className="space-y-4">
                    {inspections.map((i) => (
                      <li key={i.id} className="border-b border-navy-50 pb-4 last:border-0 last:pb-0"><InspectionEntry i={i} urls={urls} /></li>
                    ))}
                  </ol>
                )}
              </CardBody>
            </Card>
          )}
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
