"use client";
import { PackagePlus, PackageSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DialogButton } from "@/components/ui/dialog-button";
import { StaffFoundForm } from "@/components/lost-found/lf-forms";
import { LF_STATUS, lfCode, type LfStatus } from "@/lib/lost-found";
import { timeAgo } from "@/lib/format";

export type StaffFoundItem = {
  id: string; item_no: number; description: string; room_number: string | null; found_location: string | null;
  found_at: string; storage_location: string | null; status: LfStatus;
};

export function LogFoundButton({ rooms, roomId, className }: { rooms: { id: string; room_number: string }[]; roomId?: string; className?: string }) {
  return (
    <DialogButton title="Log a found item" description="You'll get a number (LF-0001…). Write it on the item's tag." size="sm"
      label={<><PackagePlus />Found something</>} variant="secondary" buttonSize="lg" className={className ?? "w-full"}>
      <StaffFoundForm rooms={rooms} roomId={roomId} />
    </DialogButton>
  );
}

export function StaffFoundSection({ rooms, items }: { rooms: { id: string; room_number: string }[]; items: StaffFoundItem[] }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy-900"><PackageSearch className="size-4 text-amber-600" />Lost & found</h2>
      <LogFoundButton rooms={rooms} />
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((i) => (
            <li key={i.id} className="flex items-start justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-navy-100">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-navy-500">{lfCode(i.item_no)}</p>
                <p className="font-medium text-navy-900">{i.description}</p>
                <p className="text-xs text-navy-500">{i.room_number ? `Room ${i.room_number}` : i.found_location ?? "Public area"} · {timeAgo(i.found_at)}{i.storage_location ? ` · ${i.storage_location}` : ""}</p>
              </div>
              <Badge tone={LF_STATUS[i.status].tone} dot>{LF_STATUS[i.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
