import type { Metadata } from "next";
import { VipChip } from "@/components/rooms/room-flags";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, EmptyState, Table, Th, Td } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkTabs } from "@/components/ui/tabs";
import { DateFilter, FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { StayStatusBadge } from "@/components/ui/status";
import { StayActions } from "@/components/stays/stay-actions";
import { STAY_SELECT, type StayRow } from "@/lib/queries";
import { addDays, dateIn, formatDate, formatDateTime, nights, todayIn } from "@/lib/format";
import { isUuid, searchTerm } from "@/lib/utils";

export const metadata: Metadata = { title: "Stays" };

const VIEWS = [
  { key: "active", label: "Current & upcoming" },
  { key: "arrivals", label: "Arrivals today" },
  { key: "departures", label: "Departures today" },
  { key: "in_house", label: "In house" },
  { key: "history", label: "Checked out" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

export default async function StaysPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view = VIEWS.some((v) => v.key === sp.view) ? sp.view! : "active";
  const props = await getProperties();
  const today = new Map(props.map((p) => [p.id, todayIn(p.timezone)]));
  const days = [...today.values()].sort();
  const minD = days[0] ?? new Date().toISOString().slice(0, 10);
  const maxD = days[days.length - 1] ?? minD;
  const supabase = await createClient();
  const term = sp.q ? searchTerm(sp.q) : "";
  const select = term ? STAY_SELECT.replace("guest:guests!stays_guest_id_owner_id_fkey(", "guest:guests!stays_guest_id_owner_id_fkey!inner(") : STAY_SELECT;
  let q = supabase.from("stays").select(select).limit(300);
  if (term) q = q.ilike("guest.full_name", `%${term}%`);
  if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  if (sp.from) q = q.gte("expected_checkout_date", sp.from);
  if (sp.to) q = q.lte("arrival_date", sp.to);
  switch (view) {
    case "active": q = q.in("status", ["reserved", "checked_in"]).order("arrival_date"); break;
    case "arrivals": q = q.in("status", ["reserved", "checked_in"]).gte("arrival_date", minD).lte("arrival_date", maxD).order("arrival_date"); break;
    case "departures": q = q.or(`and(status.eq.checked_in,expected_checkout_date.lte.${maxD}),and(status.eq.checked_out,actual_checkout_at.gte.${addDays(minD, -1)})`).order("expected_checkout_date"); break;
    case "in_house": q = q.eq("status", "checked_in").order("expected_checkout_date"); break;
    case "history": q = q.eq("status", "checked_out").order("actual_checkout_at", { ascending: false }); break;
    case "cancelled": q = q.in("status", ["cancelled", "no_show"]).order("arrival_date", { ascending: false }); break;
    default: q = q.order("arrival_date", { ascending: false });
  }
  const { data } = await q;
  let stays = (data as unknown as StayRow[]) ?? [];
  const t = (s: StayRow) => today.get(s.property_id) ?? minD;
  if (view === "arrivals") stays = stays.filter((s) => s.arrival_date === t(s));
  if (view === "departures") stays = stays.filter((s) => (s.status === "checked_in" && s.expected_checkout_date <= t(s)) || (s.actual_checkout_at && dateIn(s.actual_checkout_at, s.property.timezone) === t(s)));
  const auto = new Map(props.map((p) => [p.id, p.auto_create_cleaning_task]));
  const href = (v: string) => `/stays?${new URLSearchParams(Object.entries({ ...sp, view: v }).filter(([, x]) => x) as [string, string][])}`;

  return (
    <>
      <PageHeader title="Stays" description="Reservations, check-ins and check-outs" actions={<ButtonLink href="/stays/new"><Plus /> New stay</ButtonLink>} />
      <LinkTabs active={view} tabs={VIEWS.map((v) => ({ ...v, href: href(v.key) }))} />
      <FilterBar>
        <SearchFilter placeholder="Search guest name…" />
        {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
        <DateFilter name="from" label="From" />
        <DateFilter name="to" label="To" />
      </FilterBar>
      <Card>
        {stays.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No stays here" description="Create a stay to assign a guest to a room." action={<ButtonLink href="/stays/new"><Plus /> New stay</ButtonLink>} />
        ) : (
          <Table>
            <thead><tr><Th>Guest</Th><Th>Room</Th><Th>Status</Th><Th>Arrival</Th><Th>Expected out</Th><Th>Actual out</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>
              {stays.map((s) => {
                const overdue = s.status === "checked_in" && s.expected_checkout_date < t(s);
                return (
                  <tr key={s.id} className="hover:bg-navy-50/40">
                    <Td><Link href={`/stays/${s.id}`} className="font-medium text-navy-950 hover:text-ocean-700">{s.guest.full_name}</Link>{s.guest.vip && <VipChip className="ml-1.5" />}<span className="block text-xs text-navy-500">{s.number_of_guests} guest(s) · {nights(s.arrival_date, s.expected_checkout_date)} night(s)</span></Td>
                    <Td><Link href={`/rooms/${s.room.id}`} className="hover:text-ocean-700">{s.room.room_number}</Link>{props.length > 1 && <span className="block text-xs text-navy-500">{s.property.name}</span>}</Td>
                    <Td><StayStatusBadge status={s.status} /></Td>
                    <Td>{formatDate(s.arrival_date)}</Td>
                    <Td className={overdue ? "font-medium text-rose-600" : undefined}>{formatDate(s.expected_checkout_date)}{overdue && " · overdue"}</Td>
                    <Td>{s.actual_checkout_at ? formatDateTime(s.actual_checkout_at, s.property.timezone) : "—"}</Td>
                    <Td className="text-right"><div className="flex justify-end"><StayActions stay={s} today={t(s)} autoCreateTask={auto.get(s.property_id) ?? true} size="sm" compact /></div></Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
