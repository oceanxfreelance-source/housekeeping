"use client";
import * as React from "react";
import { Ban, CheckCircle2, MoonStar, Play, RotateCcw, UserPlus, XCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { assignTask, cancelCleaning, completeCleaning, reopenTask, skipCleaning, startCleaning } from "@/lib/actions/housekeeping";
import type { TaskStatus } from "@/lib/types";
import { LiveTimer } from "./live-timer";

export function CompleteButton({ taskId, size = "md" }: { taskId: string; size?: "sm" | "md" }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size={size} variant="accent" onClick={() => setOpen(true)}><CheckCircle2 /> Complete cleaning</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Complete cleaning" description="The finish time is recorded now and the duration is calculated from the actual start time." size="sm">
        <ActionForm action={completeCleaning.bind(null, taskId)} onSuccess={() => setOpen(false)}>
          <FormField name="notes" label="Cleaning notes" hint="Optional — anything the next person should know">
            <Textarea id="notes" name="notes" rows={3} placeholder="e.g. Replaced bulb in bathroom" />
          </FormField>
          <FormActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <SubmitButton variant="accent"><CheckCircle2 /> Mark complete</SubmitButton>
          </FormActions>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function AssignButton({ taskId, current, size = "md" }: { taskId: string; current: string | null; size?: "sm" | "md" }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size={size} variant="secondary" onClick={() => setOpen(true)}><UserPlus /> {current ? "Reassign" : "Assign"}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Assign cleaning task" size="sm">
        <ActionForm action={assignTask.bind(null, taskId)} onSuccess={() => setOpen(false)}>
          <FormField name="assigned_to" label="Housekeeper" hint="Leave empty to unassign">
            <Input id="assigned_to" name="assigned_to" defaultValue={current ?? ""} autoFocus />
          </FormField>
          <FormActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <SubmitButton>Save</SubmitButton>
          </FormActions>
        </ActionForm>
      </Dialog>
    </>
  );
}

function SkipButtons({ taskId, size }: { taskId: string; size: "sm" | "md" }) {
  return (
    <>
      <ActionButton size={size} variant="ghost" className="text-rose-700" action={skipCleaning.bind(null, taskId, "refused")}
        confirm={{ title: "Guest refused service?", description: "The task is logged as not done (Refused). You can reopen it later." , confirmLabel: "Log as refused" }}>
        <Ban /> Refused
      </ActionButton>
      <ActionButton size={size} variant="ghost" className="text-violet-700" action={skipCleaning.bind(null, taskId, "dnd")}
        confirm={{ title: "Room on Do Not Disturb?", description: "The task is logged as not done (DND) and the room's Do Not Disturb flag is turned on. You can reopen it later.", confirmLabel: "Log as DND" }}>
        <MoonStar /> DND
      </ActionButton>
    </>
  );
}

export function TaskActions({
  task,
  size = "md",
  compact,
}: {
  task: { id: string; status: TaskStatus; started_at: string | null; assigned_to: string | null };
  size?: "sm" | "md";
  compact?: boolean;
}) {
  if (task.status === "pending") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton size={size} variant="primary" action={startCleaning.bind(null, task.id)}><Play /> Start cleaning</ActionButton>
        {!compact && <AssignButton taskId={task.id} current={task.assigned_to} size={size} />}
        {!compact && <SkipButtons taskId={task.id} size={size} />}
        {!compact && (
          <ActionButton size={size} variant="ghost" action={cancelCleaning.bind(null, task.id)}
            confirm={{ title: "Cancel this cleaning task?", description: "The room's housekeeping status is not changed.", confirmLabel: "Cancel task", danger: true }}>
            <XCircle /> Cancel
          </ActionButton>
        )}
      </div>
    );
  }
  if (task.status === "in_progress") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {task.started_at && (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 text-sm font-semibold text-sky-700 tabular-nums ring-1 ring-sky-200">
            <span className="size-2 animate-pulse rounded-full bg-sky-500" />
            <LiveTimer since={task.started_at} />
          </span>
        )}
        <CompleteButton taskId={task.id} size={size} />
        {!compact && <SkipButtons taskId={task.id} size={size} />}
        {!compact && (
          <ActionButton size={size} variant="ghost" action={cancelCleaning.bind(null, task.id)}
            confirm={{ title: "Stop and cancel cleaning?", description: "The room will go back to 'cleaning required'.", confirmLabel: "Cancel cleaning", danger: true }}>
            <XCircle /> Cancel
          </ActionButton>
        )}
      </div>
    );
  }
  if (task.status === "cancelled" && !compact) {
    return <ActionButton size={size} variant="secondary" action={reopenTask.bind(null, task.id)}><RotateCcw /> Reopen task</ActionButton>;
  }
  return null;
}
