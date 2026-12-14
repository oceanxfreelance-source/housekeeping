import { BedDouble, Building2, CheckCircle2, DoorOpen, Loader, LogIn, LogOut, SprayCan, Users } from "lucide-react";
import { StatCard } from "@/components/ui/misc";
import type { DashboardSummary } from "@/lib/types";

export function SummaryCards({ s, propertyId, showProperties = true }: { s: DashboardSummary; propertyId?: string; showProperties?: boolean }) {
  const p = propertyId ? `&property=${propertyId}` : "";
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
      {showProperties && <StatCard label="Properties" value={s.total_properties} icon={Building2} href="/properties" />}
      <StatCard label="Total rooms" value={s.total_rooms} icon={BedDouble} href={`/rooms?${p.slice(1)}`} />
      <StatCard label="Occupied" value={s.occupied_rooms} icon={Users} tone="blue" href={`/rooms?status=occupied${p}`}
        hint={s.total_rooms ? `${Math.round((s.occupied_rooms / s.total_rooms) * 100)}% occupancy` : undefined} />
      <StatCard label="Available" value={s.available_rooms} icon={DoorOpen} tone="green" href={`/rooms?status=available${p}`} />
      <StatCard label="Arrivals today" value={s.arrivals_today} icon={LogIn} tone="violet" href={`/stays?view=arrivals${p}`}
        hint={s.arrivals_pending ? `${s.arrivals_pending} not checked in` : s.arrivals_today ? "All checked in" : undefined} />
      <StatCard label="Departures today" value={s.departures_today} icon={LogOut} tone="amber" href={`/stays?view=departures${p}`}
        hint={s.departures_pending ? `${s.departures_pending} still in house` : s.departures_today ? "All checked out" : undefined} />
      <StatCard label="Needs cleaning" value={s.rooms_requiring_cleaning} icon={SprayCan} tone="rose" href={`/rooms?status=cleaning_required${p}`} />
      <StatCard label="Cleaning in progress" value={s.cleaning_in_progress} icon={Loader} tone="sky" href={`/housekeeping?status=in_progress${p}`} />
      <StatCard label="Cleaned today" value={s.cleaning_completed_today} icon={CheckCircle2} tone="green" href={`/housekeeping?status=completed${p}`} />
      {!showProperties && (
        <StatCard label="Pending tasks" value={s.tasks_pending} icon={SprayCan} tone="amber" href={`/housekeeping?status=pending${p}`}
          hint={s.tasks_overdue ? `${s.tasks_overdue} overdue` : undefined} />
      )}
    </div>
  );
}
