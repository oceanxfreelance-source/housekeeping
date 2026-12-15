import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, LayoutGrid, List, Plus, Rows3 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, EmptyState, Table, Th, Td } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { RoomFlags } from "@/components/rooms/room-flags";
import { QrCode } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DialogButton } from "@/components/ui/dialog-button";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { RoomCard } from "@/components/rooms/room-card";
import { BulkRoomsForm } from "@/components/rooms/bulk-rooms-form";
import { RoomStatusBadge } from "@/components/ui/status";
import { ROOM_STATUS, ROOM_STATUS_ORDER } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { cn, isUuid, searchTerm } from "@/lib/utils";
import type { RoomOverview, RoomStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const props = await getProperties();
  const supabase = await createClient();
  let q = supabase.from("room_overview").select("*").order("property_name").order("room_number");
  if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  const term = sp.q ? searchTerm(sp.q) : "";
  if (term) q = q.or(`room_number.ilike.%${term}%,name.ilike.%${term}%,room_type.ilike.%${term}%,current_guest_name.ilike.%${term}%`);
  const { data } = await q;
  const all = (data as RoomOverview[]) ?? [];
  const status = sp.status as RoomStatus | "vacant" | undefined;
  const isVacant = (r: RoomOverview) => !r.current_stay_id && !r.out_of_service && r.designation !== "shutdown";
  const rooms = status === "vacant" ? all.filter(isVacant) : status && ROOM_STATUS[status] ? all.filter((r) => r.status === status) : all;
  const view = sp.view === "list" ? "list" : "grid";
  const counts = all.reduce<Record<string, number>>((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
  const qs = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/rooms${u.size ? `?${u}` : ""}`;
  };

  if (props.length === 0) {
    return (
      <>
        <PageHeader title="Rooms" />
        <Card><EmptyState icon={BedDouble} title="Create a property first" description="Rooms always belong to a property." action={<ButtonLink href="/properties/new"><Plus /> Add property</ButtonLink>} /></Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Rooms"
        description={`${all.length} room${all.length === 1 ? "" : "s"}${props.length > 1 ? ` across ${props.length} properties` : ""}`}
        actions={
          <>
            <ButtonLink href="/rooms/qr" variant="secondary"><QrCode /> QR codes</ButtonLink>
            <DialogButton variant="secondary" title="Add a range of rooms" description="Quickly create numbered rooms, e.g. 101 to 110." label={<><Rows3 /> Bulk add</>}>
              <BulkRoomsForm properties={props} defaultPropertyId={isUuid(sp.property) ? sp.property : undefined} />
            </DialogButton>
            <ButtonLink href={`/rooms/new${isUuid(sp.property) ? `?property=${sp.property}` : ""}`}><Plus /> Add room</ButtonLink>
          </>
        }
      />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        <Link href={qs({ status: undefined })} scroll={false} className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset", !status ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-600 ring-navy-200 hover:bg-navy-50")}>
          All <span className="opacity-70">{all.length}</span>
        </Link>
        <Link href={qs({ status: "vacant" })} scroll={false} className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset", status === "vacant" ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-600 ring-navy-200 hover:bg-navy-50")}>
          Vacant <span className="opacity-70">{all.filter(isVacant).length}</span>
        </Link>
        {ROOM_STATUS_ORDER.map((s) => (
          <Link key={s} href={qs({ status: s })} scroll={false} className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset", status === s ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-600 ring-navy-200 hover:bg-navy-50")}>
            {ROOM_STATUS[s].label} <span className="opacity-70">{counts[s] ?? 0}</span>
          </Link>
        ))}
      </div>
      <FilterBar>
        <SearchFilter placeholder="Search room, type or guest…" />
        {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
        <div className="flex gap-1 sm:ml-auto">
          <ButtonLink href={qs({ view: undefined })} scroll={false} size="icon" variant={view === "grid" ? "primary" : "secondary"} aria-label="Grid view"><LayoutGrid /></ButtonLink>
          <ButtonLink href={qs({ view: "list" })} scroll={false} size="icon" variant={view === "list" ? "primary" : "secondary"} aria-label="List view"><List /></ButtonLink>
        </div>
      </FilterBar>
      {rooms.length === 0 ? (
        <Card><EmptyState icon={BedDouble} title={all.length ? "No rooms match these filters" : "No rooms yet"} description={all.length ? "Try clearing the search or status filter." : "Add your first room to get started."} action={!all.length && <ButtonLink href="/rooms/new"><Plus /> Add room</ButtonLink>} /></Card>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {rooms.map((r) => <RoomCard key={r.id} room={r} showProperty={props.length > 1} />)}
        </div>
      ) : (
        <Card>
          <Table>
            <thead><tr><Th>Room</Th><Th>Property</Th><Th>Type</Th><Th>Status</Th><Th>Guest</Th><Th>Expected out</Th></tr></thead>
            <tbody>
              {rooms.map((r) => (
                <tr key={r.id} className="hover:bg-navy-50/40">
                  <Td><Link href={`/rooms/${r.id}`} className="font-semibold text-navy-950 hover:text-ocean-700">{r.room_number}</Link>{r.name && <span className="ml-1.5 text-navy-500">{r.name}</span>}</Td>
                  <Td>{r.property_name}</Td>
                  <Td>{r.room_type} · {r.capacity}</Td>
                  <Td><span className="flex flex-wrap items-center gap-1"><RoomStatusBadge status={r.status} /><RoomFlags dnd={r.dnd} makeUp={r.make_up_requested} vip={r.current_guest_name ? r.current_guest_vip : r.next_guest_vip} requests={r.open_requests} /></span></Td>
                  <Td>{r.current_guest_name ?? (r.next_guest_name ? <span className="text-navy-500">Next: {r.next_guest_name}</span> : "—")}</Td>
                  <Td>{formatDate(r.current_expected_checkout)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </>
  );
}
