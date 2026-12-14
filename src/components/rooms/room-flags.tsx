import { BellRing, Crown, MoonStar, SprayCan } from "lucide-react";
import { cn } from "@/lib/utils";

const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ring-1 ring-inset [&_svg]:size-3";

export function DndChip({ className }: { className?: string }) {
  return <span className={cn(chip, "bg-indigo-600 text-white ring-indigo-700", className)} title="Do Not Disturb"><MoonStar />DND</span>;
}
export function MakeUpChip({ className }: { className?: string }) {
  return <span className={cn(chip, "bg-sky-500 text-white ring-sky-600", className)} title="Make Up Room requested"><SprayCan />Make up</span>;
}
export function VipChip({ className }: { className?: string }) {
  return <span className={cn(chip, "bg-amber-100 text-amber-800 ring-amber-300", className)} title="VIP guest"><Crown />VIP</span>;
}
export function RequestsChip({ count, className }: { count: number; className?: string }) {
  return <span className={cn(chip, "bg-rose-50 text-rose-700 ring-rose-200", className)} title="Open guest requests"><BellRing />{count}</span>;
}

/** All service flags for a room, in priority order. */
export function RoomFlags({ dnd, makeUp, vip, requests, className }: { dnd?: boolean; makeUp?: boolean; vip?: boolean; requests?: number; className?: string }) {
  if (!dnd && !makeUp && !vip && !requests) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-1", className)}>
      {dnd && <DndChip />}
      {makeUp && <MakeUpChip />}
      {vip && <VipChip />}
      {!!requests && <RequestsChip count={requests} />}
    </span>
  );
}
