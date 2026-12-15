"use client";
import { ClipboardCheck, Wrench } from "lucide-react";
import { DialogButton } from "@/components/ui/dialog-button";
import { FixForm, InspectForm } from "@/components/inspections/inspection-forms";
import { InspectionBadge, InspectionEntry, PhotoThumbs } from "@/components/inspections/inspection-view";
import { TASK_TYPE } from "@/lib/constants";
import { formatDuration, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GuestLine } from "./staff-cards";
import type { StaffFollowUp, StaffInspectItem } from "./staff-types";

/** Room attendant: a room the supervisor sent back, with their notes and photos. */
export function FollowUpCard({ f, urls }: { f: StaffFollowUp; urls: Record<string, string> }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card ring-2 ring-rose-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-rose-600 uppercase">Fix needed</p>
          <p className="text-2xl leading-tight font-bold text-navy-950">{f.room_number}</p>
          <p className="text-xs text-navy-500">{TASK_TYPE[f.task_type]} · from {f.inspector_name} · {timeAgo(f.created_at)}</p>
        </div>
        <Wrench className="size-6 shrink-0 text-rose-500" />
      </div>
      {f.notes && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm whitespace-pre-line text-rose-900">{f.notes}</p>}
      <PhotoThumbs paths={f.photo_paths} urls={urls} />
      <DialogButton title={`Room ${f.room_number} fixed`} description="Your supervisor will check it again." size="sm"
        label={<><Wrench />I fixed it</>} variant="accent" buttonSize="lg" className="mt-3 w-full">
        <FixForm id={f.id} taskId={f.task_id} />
      </DialogButton>
    </div>
  );
}

/** Supervisor: a finished cleaning to inspect, or waiting on / back from a fix. */
export function InspectCard({ item, urls }: { item: StaffInspectItem; urls: Record<string, string> }) {
  const st = item.inspection?.status;
  const canInspect = !st || st === "fixed";
  return (
    <div className={cn("rounded-2xl bg-white p-4 shadow-card ring-1", st === "fixed" ? "ring-2 ring-amber-300" : !st ? "ring-2 ring-sky-200" : "ring-navy-100", st === "passed" && "opacity-75")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl leading-none font-bold text-navy-950">{item.room_number}</p>
          <p className="mt-1 text-sm text-navy-600">{TASK_TYPE[item.task_type]}</p>
          <p className="text-xs text-navy-500">
            Cleaned{item.cleaned_by ? ` by ${item.cleaned_by}` : ""} · {timeAgo(item.completed_at)}
            {item.duration_seconds != null ? ` · ${formatDuration(item.duration_seconds)}` : ""}
          </p>
          <GuestLine className="mt-1" name={item.guest_name} arriving={item.arriving_guest_name} />
        </div>
        {st ? <InspectionBadge status={st} /> : <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-sky-200">To inspect</span>}
      </div>
      {item.inspection && item.inspection.status !== "passed" && (
        <div className="mt-3 border-t border-navy-50 pt-3"><InspectionEntry i={item.inspection} urls={urls} /></div>
      )}
      {canInspect && (
        <DialogButton title={`Inspect room ${item.room_number}`} description={st === "fixed" ? "Check the fix, then pass it or send it back." : "Pass it, or send it back with photos."}
          size="sm" label={<><ClipboardCheck />{st === "fixed" ? "Inspect again" : "Inspect"}</>} variant="primary" buttonSize="lg" className="mt-3 w-full">
          <InspectForm taskId={item.task_id} roomNumber={item.room_number} attendant={item.cleaned_by} />
        </DialogButton>
      )}
    </div>
  );
}
