import { BadgeCheck, BellRing, ClipboardCheck, UserCheck, PackageSearch, CalendarClock, CreditCard, LogIn, LogOut, SprayCan, TimerOff, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

const MAP: Record<string, { icon: React.ElementType; cls: string }> = {
  arrival: { icon: LogIn, cls: "bg-violet-50 text-violet-600" },
  departure: { icon: LogOut, cls: "bg-amber-50 text-amber-600" },
  cleaning_required: { icon: SprayCan, cls: "bg-rose-50 text-rose-600" },
  pending_tasks: { icon: ClipboardList, cls: "bg-sky-50 text-sky-600" },
  task_overdue: { icon: TimerOff, cls: "bg-orange-50 text-orange-600" },
  cleaning_completed: { icon: BadgeCheck, cls: "bg-emerald-50 text-emerald-600" },
  subscription: { icon: CreditCard, cls: "bg-ocean-50 text-ocean-600" },
  service_request: { icon: BellRing, cls: "bg-fuchsia-50 text-fuchsia-600" },
  staff_request: { icon: UserCheck, cls: "bg-teal-50 text-teal-600" },
  lost_found: { icon: PackageSearch, cls: "bg-amber-50 text-amber-600" },
  inspection: { icon: ClipboardCheck, cls: "bg-rose-50 text-rose-600" },
};

export function NotificationIcon({ type }: { type: string }) {
  const { icon: Icon, cls } = MAP[type] ?? { icon: CalendarClock, cls: "bg-navy-50 text-navy-600" };
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", cls)}>
      <Icon className="size-4" />
    </span>
  );
}
