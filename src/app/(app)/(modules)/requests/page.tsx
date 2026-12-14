import type { Metadata } from "next";
import Link from "next/link";
import { BellRing, Check, Play, QrCode, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ActionButton } from "@/components/ui/action-button";
import { LinkTabs } from "@/components/ui/tabs";
import { FilterBar, SelectFilter } from "@/components/ui/filters";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { PriorityBadge } from "@/components/ui/status";
import { RequestIcon } from "@/components/requests/request-icon";
import { AssignSelect, NewRequestButton } from "@/components/requests/request-controls";
import { setRequestStatus } from "@/lib/actions/requests";
import { REQUEST_CATEGORY, REQUEST_STATUS } from "@/lib/constants";
import { formatDateTime, formatDuration, timeAgo } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import type { ServiceRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Guest requests" };

type Row = ServiceRequest & { room: { id: string; room_number: string }; property: { name: string; timezone: string } };

const SOURCE: Record<ServiceRequest["source"], { label: string; tone: "violet" | "sky" | "navy" }> = {
  guest: { label: "Guest QR", tone: "violet" },
  staff: { label: "Staff", tone: "sky" },
  owner: { label: "Reception", tone: "navy" },
};

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view = sp.view === "done" || sp.view === "all" ? sp.view : "open";
  const supabase = await createClient();
  const [props, team] = await Promise.all([getProperties(), getTeam()]);

  let q = supabase.from("service_requests")
    .select("*, room:rooms!service_requests_room_id_owner_id_fkey(id,room_number), property:properties!service_requests_property_id_owner_id_fkey(name,timezone)")
    .limit(300);
  if (view === "open") q = q.in("status", ["new", "acknowledged", "in_progress"]).order("created_at", { ascending: true });
  else if (view === "done") q = q.in("status", ["completed", "cancelled"]).order("created_at", { ascending: false });
  else q = q.order("created_at", { ascending: false });
  if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  if (sp.category && sp.category in REQUEST_CATEGORY) q = q.eq("category", sp.category);

  const [{ data }, { count: openCount }, { data: rooms }] = await Promise.all([
    q,
    supabase.from("service_requests").select("id", { count: "exact", head: true }).in("status", ["new", "acknowledged", "in_progress"]),
    supabase.from("room_overview").select("id,room_number,property_name").order("property_name").order("room_number"),
  ]);
  const list = (data as Row[]) ?? [];
  const roomOpts = ((rooms as { id: string; room_number: string; property_name: string }[]) ?? []).map((r) => ({ id: r.id, label: props.length > 1 ? `${r.room_number} · ${r.property_name}` : `Room ${r.room_number}` }));
  const teamOpts = team.map((m) => ({ user_id: m.user_id, display_name: m.display_name, active: m.active }));

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3">Guest requests <AutoRefresh seconds={15} /></span>}
        description="Requests from room QR codes, your staff and reception"
        actions={<>
          <ButtonLink href="/rooms/qr" variant="secondary"><QrCode />Room QR codes</ButtonLink>
          {roomOpts.length > 0 && <NewRequestButton rooms={roomOpts} team={teamOpts} />}
        </>}
      />
      <LinkTabs active={view} tabs={[
        { key: "open", label: "Open", href: "/requests", count: openCount ?? 0 },
        { key: "done", label: "Completed", href: "/requests?view=done" },
        { key: "all", label: "All", href: "/requests?view=all" },
      ]} />
      <FilterBar>
        <SelectFilter name="category" allLabel="All request types" options={Object.entries(REQUEST_CATEGORY).map(([k, v]) => ({ value: k, label: v.label }))} />
        {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
      </FilterBar>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={BellRing} title={view === "open" ? "No open requests" : "Nothing here yet"}
            description={view === "open" ? "When a guest scans the QR code in their room and asks for something, it appears here instantly." : "Completed and cancelled requests are kept here."}
            action={view === "open" ? <ButtonLink href="/rooms/qr" variant="secondary"><QrCode />Print room QR codes</ButtonLink> : undefined} />
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((r) => {
            const open = r.status === "new" || r.status === "acknowledged" || r.status === "in_progress";
            return (
              <Card key={r.id} className={r.status === "new" ? "ring-2 ring-rose-200" : undefined}>
                <div className="flex gap-3 p-4">
                  <RequestIcon category={r.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/rooms/${r.room.id}`} className="text-base font-semibold text-navy-950 hover:text-ocean-700">Room {r.room.room_number}</Link>
                      <span className="font-medium text-navy-700">{REQUEST_CATEGORY[r.category].label}</span>
                      <Badge tone={REQUEST_STATUS[r.status].tone} dot>{REQUEST_STATUS[r.status].label}</Badge>
                      {r.priority !== "normal" && <PriorityBadge priority={r.priority} />}
                    </div>
                    {r.details && <p className="mt-1 text-sm text-navy-700">{r.details}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-500">
                      <Badge tone={SOURCE[r.source].tone}>{SOURCE[r.source].label}</Badge>
                      {r.guest_name && <span>from {r.guest_name}</span>}
                      {props.length > 1 && <span>· {r.property.name}</span>}
                      <span title={formatDateTime(r.created_at, r.property.timezone)}>· {timeAgo(r.created_at)}</span>
                      {r.completion_seconds != null && <span>· done in {formatDuration(r.completion_seconds)}</span>}
                      {!open && r.assigned_name && <span>· by {r.assigned_name}</span>}
                    </p>
                    {r.resolution_notes && <p className="mt-1 text-xs text-navy-500 italic">“{r.resolution_notes}”</p>}
                    {open && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <AssignSelect requestId={r.id} value={r.assigned_user_id} team={teamOpts} />
                        {r.status === "new" && <ActionButton size="sm" variant="secondary" action={setRequestStatus.bind(null, r.id, "acknowledged")}><Check />Accept</ActionButton>}
                        {r.status !== "in_progress" && <ActionButton size="sm" variant="secondary" action={setRequestStatus.bind(null, r.id, "in_progress")}><Play />Start</ActionButton>}
                        <ActionButton size="sm" variant="accent" action={setRequestStatus.bind(null, r.id, "completed")}><Check />Done</ActionButton>
                        <ActionButton size="sm" variant="ghost" action={setRequestStatus.bind(null, r.id, "cancelled")} confirm={{ title: "Cancel this request?", confirmLabel: "Cancel request", danger: true }}><X />Cancel</ActionButton>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
