"use client";
import { ArrowRight, Check, CirclePlay, Hand, MoonStar, RotateCcw, SprayCan, TriangleAlert, User, Wrench } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { DialogButton, useCloseDialog } from "@/components/ui/dialog-button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LiveTimer } from "@/components/housekeeping/live-timer";
import { RoomFlags, DndChip } from "@/components/rooms/room-flags";
import { RequestIcon } from "@/components/requests/request-icon";
import { PriorityBadge, RoomStatusBadge } from "@/components/ui/status";
import { staffCompleteTask, staffReportIssue, staffRequest, staffSetFlag, staffTask } from "@/lib/actions/staff";
import { REQUEST_CATEGORY, REQUEST_STATUS, SKIP_REASON, TASK_TYPE } from "@/lib/constants";
import { SkipToggle, SwipeSkip } from "@/components/housekeeping/swipe-skip";
import { formatDuration, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StaffRequest, StaffRoom, StaffTask } from "./staff-types";
import { LogFoundButton } from "./staff-found";
import { InspectionBadge } from "@/components/inspections/inspection-view";

/** Guest names only: no contact details are sent to staff. */
export function GuestLine({ name, arriving, className }: { name?: string | null; arriving?: string | null; className?: string }) {
  if (!name && !arriving) return null;
  return (
    <div className={cn("space-y-0.5 text-sm", className)}>
      {name && <p className="flex min-w-0 items-center gap-1.5 text-navy-700"><User className="size-3.5 shrink-0 text-navy-400" /><span className="truncate">{name}</span></p>}
      {arriving && <p className="flex min-w-0 items-center gap-1.5 text-emerald-700"><ArrowRight className="size-3.5 shrink-0" /><span className="truncate">Arriving: {arriving}</span></p>}
    </div>
  );
}

function CompleteForm({ taskId }: { taskId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={staffCompleteTask.bind(null, taskId)} onSuccess={close}>
      <FormField name="notes" label="Notes for your manager" hint="Optional — e.g. missing items, damage">
        <Textarea id="notes" name="notes" rows={3} maxLength={1000} />
      </FormField>
      <FormActions>
        <Button variant="secondary" onClick={close}>Back</Button>
        <SubmitButton variant="accent" size="lg"><Check />Finish cleaning</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function TaskCard({ task }: { task: StaffTask }) {
  const skipped = task.status === "cancelled" && !!task.skip_reason;
  const done = task.status === "completed" || task.status === "cancelled";
  const open = task.status === "pending" || task.status === "in_progress";
  return (
    <SwipeSkip enabled={open} onSkip={(reason) => staffTask(task.id, reason)} className="shadow-card">
    <div className={cn("rounded-2xl bg-white p-4 ring-1 ring-inset", task.status === "in_progress" ? "ring-2 ring-sky-300" : "ring-navy-100", done && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl leading-none font-bold text-navy-950">{task.room_number}</p>
          <p className="mt-1 text-sm text-navy-600">{TASK_TYPE[task.task_type]}</p>
          <GuestLine className="mt-1" name={task.guest_name} arriving={task.arriving_guest_name} />
        </div>
        <div className="flex flex-col items-end gap-1">
          {task.priority !== "normal" && <PriorityBadge priority={task.priority} />}
          {!task.assigned_to_me && !done && <Badge tone="slate">Unassigned</Badge>}
        </div>
      </div>
      <RoomFlags className="mt-2" dnd={task.dnd} makeUp={task.make_up_requested} />
      {task.notes && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm whitespace-pre-line text-amber-900">{task.notes}</p>}
      {task.status === "in_progress" && task.started_at && (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-sky-700">
          <span className="size-2 animate-pulse rounded-full bg-sky-500" />Cleaning · <LiveTimer since={task.started_at} className="tabular-nums" />
        </p>
      )}
      {task.status === "completed" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-emerald-700">✓ Done{task.duration_seconds != null ? ` in ${formatDuration(task.duration_seconds)}` : ""}</p>
          <InspectionBadge status={task.inspection} />
        </div>
      )}
      {skipped && task.skip_reason && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Badge tone={SKIP_REASON[task.skip_reason].tone} dot>{SKIP_REASON[task.skip_reason].label} · {SKIP_REASON[task.skip_reason].description}</Badge>
          <ActionButton size="sm" variant="secondary" action={staffTask.bind(null, task.id, "reopen")}><RotateCcw />Undo</ActionButton>
        </div>
      )}
      {open && (
        <div className="mt-4 grid grid-cols-1 gap-2">
          {task.status === "pending" && (
            <ActionButton size="lg" variant="accent" className="w-full" action={staffTask.bind(null, task.id, "start")}
              confirm={task.dnd ? { title: `Room ${task.room_number} has Do Not Disturb on`, description: "Only start if the guest has allowed you in.", confirmLabel: "Start anyway" } : undefined}>
              <CirclePlay />Start cleaning
            </ActionButton>
          )}
          {task.status === "in_progress" && (
            <DialogButton title={`Finish room ${task.room_number}`} label={<><Check />Finish cleaning</>} variant="accent" buttonSize="lg" className="w-full" size="sm">
              <CompleteForm taskId={task.id} />
            </DialogButton>
          )}
          <p className="flex items-center justify-between pt-1 text-xs text-navy-400">
            <span>Swipe left if guest refused or DND</span>
            <SkipToggle />
          </p>
        </div>
      )}
    </div>
    </SwipeSkip>
  );
}

export function RequestCard({ request: r }: { request: StaffRequest }) {
  const done = r.status === "completed";
  const takenByOther = !!r.assigned_name && !r.assigned_to_me;
  return (
    <div className={cn("rounded-2xl bg-white p-4 shadow-card ring-1", r.status === "new" ? "ring-2 ring-rose-300" : "ring-navy-100", done && "opacity-70")}>
      <div className="flex gap-3">
        <RequestIcon category={r.category} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-lg leading-tight font-bold text-navy-950">Room {r.room_number}</p>
            <Badge tone={REQUEST_STATUS[r.status].tone} dot>{REQUEST_STATUS[r.status].label}</Badge>
          </div>
          <p className="font-medium text-navy-800">{REQUEST_CATEGORY[r.category].label}</p>
          {r.details && <p className="mt-1 text-sm text-navy-700">{r.details}</p>}
          <p className="mt-1 text-xs text-navy-500">
            {r.guest_name ? `${r.guest_name} · ` : ""}{timeAgo(r.created_at)}
            {takenByOther ? ` · ${r.assigned_name} is on it` : ""}
          </p>
        </div>
      </div>
      {!done && !takenByOther && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {r.status === "new" ? (
            <ActionButton size="lg" variant="primary" className="col-span-2 w-full" action={staffRequest.bind(null, r.id, "accept")}><Hand />I&apos;ll take it</ActionButton>
          ) : (
            <>
              {r.status !== "in_progress" ? (
                <ActionButton size="lg" variant="secondary" className="w-full" action={staffRequest.bind(null, r.id, "start")}><CirclePlay />Start</ActionButton>
              ) : <span className="flex items-center justify-center text-sm font-medium text-sky-700">On the way…</span>}
              <ActionButton size="lg" variant="accent" className="w-full" action={staffRequest.bind(null, r.id, "complete")}><Check />Done</ActionButton>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function IssueForm({ roomId }: { roomId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={staffReportIssue.bind(null, roomId)} onSuccess={close}>
      <div className="space-y-4">
        <FormField name="title" label="What's wrong?" required><Input id="title" name="title" placeholder="e.g. AC leaking, bulb not working" maxLength={160} /></FormField>
        <FormField name="details" label="Details"><Textarea id="details" name="details" rows={3} maxLength={1000} /></FormField>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent">Report issue</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

function RoomSheet({ room }: { room: StaffRoom }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <RoomStatusBadge status={room.status} />
        <RoomFlags vip={room.vip} requests={room.open_requests} />
      </div>
      <GuestLine name={room.guest_name} arriving={room.arriving_guest_name} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ActionButton size="lg" variant={room.dnd ? "primary" : "secondary"} className="w-full" action={staffSetFlag.bind(null, room.id, "dnd", !room.dnd)}>
          <MoonStar />{room.dnd ? "Turn off DND" : "Do Not Disturb"}
        </ActionButton>
        <ActionButton size="lg" variant={room.make_up_requested ? "primary" : "secondary"} className="w-full" action={staffSetFlag.bind(null, room.id, "make_up_room", !room.make_up_requested)}>
          <SprayCan />{room.make_up_requested ? "Clear Make Up" : "Make Up Room"}
        </ActionButton>
      </div>
      <LogFoundButton rooms={[{ id: room.id, room_number: room.room_number }]} roomId={room.id} />
      <div className="border-t border-navy-100 pt-4">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-navy-900"><Wrench className="size-4 text-orange-600" />Report a problem</p>
        <IssueForm roomId={room.id} />
      </div>
    </div>
  );
}

export function RoomTile({ room }: { room: StaffRoom }) {
  return (
    <DialogButton
      title={`Room ${room.room_number}`}
      description={`${room.room_type} · ${room.property_name}`}
      variant="secondary"
      className="!h-auto !w-full !flex-col !items-start !justify-start !gap-1.5 !rounded-2xl !p-3 !text-left !whitespace-normal"
      label={
        <>
          <span className="flex w-full items-center justify-between gap-1">
            <span className="text-lg font-bold text-navy-950">{room.room_number}</span>
            {room.dnd && <DndChip />}
          </span>
          <RoomStatusBadge status={room.status} />
          {(room.guest_name || room.arriving_guest_name) && (
            <span className="block w-full truncate text-xs font-normal text-navy-600">{room.guest_name ?? `→ ${room.arriving_guest_name}`}</span>
          )}
          <RoomFlags makeUp={room.make_up_requested} vip={room.vip} requests={room.open_requests} />
        </>
      }
    >
      <RoomSheet room={room} />
    </DialogButton>
  );
}

export function BlockedNotice({ reason, business }: { reason: "inactive" | "subscription"; business: string | null }) {
  return (
    <div className="mt-10 rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-navy-100">
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><TriangleAlert className="size-7" /></div>
      <h1 className="text-lg font-semibold text-navy-950">{reason === "inactive" ? "Your access is paused" : "Not available right now"}</h1>
      <p className="mt-2 text-sm text-navy-500">
        {reason === "inactive"
          ? `Your manager${business ? ` at ${business}` : ""} has paused your staff account. Please contact them.`
          : `${business ?? "Your hotel"}'s OceanX subscription is not active. Please let your manager know.`}
      </p>
    </div>
  );
}
