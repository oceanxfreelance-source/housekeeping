import Link from "next/link";
import { ArrowRight, CalendarClock, User, Users } from "lucide-react";
import { RoomStatusBadge } from "@/components/ui/status";
import { ROOM_STATUS } from "@/lib/constants";
import { toneDot } from "@/components/ui/badge";
import { RoomFlags } from "@/components/rooms/room-flags";
import { relativeDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RoomOverview } from "@/lib/types";

export function RoomCard({ room, showProperty }: { room: RoomOverview; showProperty?: boolean }) {
  const tone = ROOM_STATUS[room.status].tone;
  return (
    <Link
      href={`/rooms/${room.id}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-white p-4 shadow-card ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", toneDot[tone])} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg leading-tight font-semibold text-navy-950">{room.room_number}</p>
          <p className="truncate text-xs text-navy-500">
            {room.name ? `${room.name} · ` : ""}
            {room.room_type}
            {showProperty ? ` · ${room.property_name}` : ""}
          </p>
        </div>
        <span className="flex items-center gap-1 text-xs text-navy-400"><Users className="size-3.5" />{room.capacity}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1"><RoomStatusBadge status={room.status} /></div>
      <RoomFlags className="mt-1.5" dnd={room.dnd} makeUp={room.make_up_requested} requests={room.open_requests}
        vip={room.current_guest_name ? room.current_guest_vip : !!room.next_guest_name && room.next_guest_vip} />
      <div className="mt-3 min-h-[2.5rem] space-y-1 text-xs text-navy-600">
        {room.current_guest_name ? (
          <>
            <p className="flex min-w-0 items-center gap-1.5"><User className="size-3.5 shrink-0 text-navy-400" /><span className="truncate">{room.current_guest_name}</span></p>
            <p className={cn("flex items-center gap-1.5", room.is_overstay && "font-medium text-rose-600")}>
              <CalendarClock className="size-3.5 text-navy-400" />
              Out {relativeDay(room.current_expected_checkout!, room.local_today)}
              {room.is_overstay && " (overdue)"}
            </p>
          </>
        ) : room.next_guest_name ? (
          <>
            <p className="flex min-w-0 items-center gap-1.5"><ArrowRight className="size-3.5 shrink-0 text-navy-400" /><span className="truncate">Next: {room.next_guest_name}</span></p>
            <p className="flex items-center gap-1.5">
              <CalendarClock className="size-3.5 shrink-0 text-navy-400" />
              Arrives {relativeDay(room.next_arrival_date!, room.local_today)}
            </p>
          </>
        ) : (
          <p className="text-navy-400">No upcoming guests</p>
        )}
      </div>
    </Link>
  );
}
