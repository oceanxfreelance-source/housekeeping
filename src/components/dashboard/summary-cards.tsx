import { Ban, BedDouble, Building2, CheckCircle2, ClipboardCheck, DoorClosed, DoorOpen, Eye, Hourglass, Loader, LogIn, LogOut, MoonStar, SprayCan, Users } from "lucide-react";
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
      <StatCard label="Vacant" value={s.vacant_rooms ?? s.available_rooms} icon={DoorOpen} tone="green" href={`/rooms?status=vacant${p}`}
        hint={s.available_rooms ? `${s.available_rooms} clean & ready` : undefined} />
      <StatCard label="Arrivals today" value={s.arrivals_today} icon={LogIn} tone="violet" href={`/stays?view=arrivals${p}`}
        hint={s.arrivals_pending ? `${s.arrivals_pending} not checked in` : s.arrivals_today ? "All checked in" : undefined} />
      <StatCard label="Departures today" value={s.departures_today} icon={LogOut} tone="amber" href={`/stays?view=departures${p}`}
        hint={s.departures_pending ? `${s.departures_pending} still in house` : s.departures_today ? "All checked out" : undefined} />
      <StatCard label="Needs cleaning" value={s.rooms_requiring_cleaning} icon={SprayCan} tone="rose" href={`/rooms?status=cleaning_required${p}`} />
      <StatCard label="Cleaning in progress" value={s.cleaning_in_progress} icon={Loader} tone="sky" href={`/housekeeping?status=in_progress${p}`} />
      <StatCard label="Cleaned today" value={s.cleaning_completed_today} icon={CheckCircle2} tone="green" href={`/housekeeping?status=completed${p}`} />
      <StatCard label="Standby (STB)" value={s.standby_rooms ?? 0} icon={Hourglass} tone="violet" href={`/rooms?status=standby${p}`} />
      <StatCard label="Out of order" value={s.maintenance_rooms} icon={Ban} tone="slate" href={`/rooms?status=maintenance${p}`} hint="OOO" />
      <StatCard label="Show villa" value={s.show_rooms ?? 0} icon={Eye} tone="orange" href={`/rooms?status=show_villa${p}`} />
      <StatCard label="Audit villa" value={s.audit_rooms ?? 0} icon={ClipboardCheck} tone="navy" href={`/rooms?status=audit_villa${p}`} />
      <StatCard label="Shutdown villa" value={s.shutdown_rooms ?? 0} icon={DoorClosed} tone="slate" href={`/rooms?status=shutdown_villa${p}`} />
      {(s.refused_today ?? 0) + (s.dnd_skipped_today ?? 0) > 0 && (
        <StatCard label="Refused / DND today" value={(s.refused_today ?? 0) + (s.dnd_skipped_today ?? 0)} icon={MoonStar} tone="rose" href={`/housekeeping?status=cancelled${p}`}
          hint={`${s.refused_today ?? 0} refused · ${s.dnd_skipped_today ?? 0} DND`} />
      )}
      {!showProperties && (
        <StatCard label="Pending tasks" value={s.tasks_pending} icon={SprayCan} tone="amber" href={`/housekeeping?status=pending${p}`}
          hint={s.tasks_overdue ? `${s.tasks_overdue} overdue` : undefined} />
      )}
    </div>
  );
}
