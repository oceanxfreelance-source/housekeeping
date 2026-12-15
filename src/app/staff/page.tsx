import Link from "next/link";
import { BedDouble, BellRing, CalendarRange, CheckCircle2, SprayCan } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { BlockedNotice, RequestCard, RoomTile, TaskCard } from "@/components/staff/staff-cards";
import type { StaffHome } from "@/components/staff/staff-types";
import { StaffTeamView, type StaffTeam } from "@/components/staff/staff-team";
import { StaffFoundSection, type StaffFoundItem } from "@/components/staff/staff-found";
import { STAFF_ROLE } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Indian/Maldives" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_home");
  if (error || !data) {
    return <BlockedNotice reason="inactive" business={null} />;
  }
  const home = data as StaffHome;
  if (home.blocked) return <BlockedNotice reason={home.blocked} business={home.business} />;

  const tasks = home.tasks ?? [];
  const requests = home.requests ?? [];
  const rooms = home.rooms ?? [];
  const openTasks = tasks.filter((t) => t.status === "pending" || t.status === "in_progress");
  const openRequests = requests.filter((r) => r.status !== "completed");
  const doneToday = tasks.filter((t) => t.status === "completed").length + requests.length - openRequests.length;
  const tab = rawTab === "requests" || rawTab === "rooms" || rawTab === "me" ? rawTab : openRequests.some((r) => r.status === "new") && rawTab !== "tasks" ? "requests" : "tasks";
  const multi = new Set(rooms.map((r) => r.property_name)).size > 1;

  const tabs = [
    { key: "tasks", label: "Cleaning", icon: SprayCan, count: openTasks.length },
    { key: "requests", label: "Requests", icon: BellRing, count: openRequests.length, alert: openRequests.some((r) => r.status === "new") },
    { key: "rooms", label: "Rooms", icon: BedDouble, count: rooms.length },
    { key: "me", label: "Me", icon: CalendarRange, count: undefined as number | undefined },
  ];
  const [teamRes, foundRes] = tab === "me" ? await Promise.all([supabase.rpc("staff_team"), supabase.rpc("staff_found_items")]) : [null, null];
  const team = (teamRes?.data as StaffTeam | null) ?? null;
  const found = (foundRes?.data as StaffFoundItem[] | null) ?? [];

  return (
    <>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-navy-500">{home.business}</p>
          <h1 className="text-xl font-semibold text-navy-950">{greeting()}, {home.member.name.split(" ")[0]}</h1>
          <p className="text-xs text-navy-400">{STAFF_ROLE[home.member.role].label} · {doneToday} done today</p>
        </div>
        <AutoRefresh seconds={15} />
      </div>

      <nav className="sticky top-14 z-10 -mx-4 mb-4 grid grid-cols-4 gap-1 bg-navy-50/90 px-4 py-2 backdrop-blur">
        {tabs.map(({ key, label, icon: Icon, count, alert }) => (
          <Link key={key} href={`/staff?tab=${key}`} scroll={false}
            className={cn("relative flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition",
              tab === key ? "bg-navy-900 text-white shadow" : "bg-white text-navy-600 ring-1 ring-navy-100")}>
            <Icon className="hidden size-4 min-[420px]:block" />{label}
            {count != null && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", tab === key ? "bg-white/20" : alert ? "bg-rose-500 text-white" : "bg-navy-100")}>{count}</span>}
          </Link>
        ))}
      </nav>

      {tab === "tasks" && (
        tasks.length === 0 ? <Empty text="No rooms to clean right now." /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {tasks.map((t) => <TaskCard key={t.id} task={multi ? { ...t, room_number: `${t.room_number} · ${t.property_name}` } : t} />)}
          </div>
        )
      )}
      {tab === "requests" && (
        requests.length === 0 ? <Empty text="No guest requests. You'll see them here as soon as a guest asks." /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {requests.map((r) => <RequestCard key={r.id} request={r} />)}
          </div>
        )
      )}
      {tab === "rooms" && (
        rooms.length === 0 ? <Empty text="No rooms yet." /> : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {rooms.map((r) => <RoomTile key={r.id} room={r} />)}
          </div>
        )
      )}
      {tab === "me" && (team ? <StaffTeamView data={team} /> : <Empty text="Your roster could not be loaded. Pull down to refresh." />)}
      {tab === "me" && <StaffFoundSection rooms={rooms.map((r) => ({ id: r.id, room_number: multi ? `${r.room_number} · ${r.property_name}` : r.room_number }))} items={found} />}
    </>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-white px-6 py-14 text-center shadow-card ring-1 ring-navy-100">
      <CheckCircle2 className="mb-3 size-10 text-emerald-500" />
      <p className="font-medium text-navy-800">All clear</p>
      <p className="mt-1 text-sm text-navy-500">{text}</p>
    </div>
  );
}
