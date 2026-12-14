import type { Metadata } from "next";
import { VipChip } from "@/components/rooms/room-flags";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState, Table, Th, Td } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { StayStatusBadge } from "@/components/ui/status";
import { formatDate } from "@/lib/format";
import { searchTerm } from "@/lib/utils";
import type { Guest, StayStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Guests" };
const PAGE = 50;

type GuestRow = Guest & { stays: { id: string; status: StayStatus; arrival_date: string; expected_checkout_date: string }[] };

export default async function GuestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createClient();
  let q = supabase.from("guests")
    .select("*, stays:stays!stays_guest_id_owner_id_fkey(id,status,arrival_date,expected_checkout_date)", { count: "exact" })
    .order(sp.sort === "recent" ? "created_at" : "full_name", { ascending: sp.sort !== "recent" })
    .range((page - 1) * PAGE, page * PAGE - 1);
  const term = sp.q ? searchTerm(sp.q) : "";
  if (term) q = q.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,country.ilike.%${term}%`);
  const { data, count } = await q;
  let guests = (data as GuestRow[]) ?? [];
  if (sp.status === "in_house") guests = guests.filter((g) => g.stays.some((s) => s.status === "checked_in"));
  if (sp.status === "upcoming") guests = guests.filter((g) => g.stays.some((s) => s.status === "reserved"));
  const pages = Math.ceil((count ?? 0) / PAGE);

  return (
    <>
      <PageHeader title="Guests" description={`${count ?? 0} guest record${count === 1 ? "" : "s"} · history is kept permanently`}
        actions={<ButtonLink href="/guests/new"><Plus /> Add guest</ButtonLink>} />
      <FilterBar>
        <SearchFilter placeholder="Search name, phone, email…" />
        <SelectFilter name="status" allLabel="All guests" options={[{ value: "in_house", label: "In house" }, { value: "upcoming", label: "Upcoming" }]} />
        <SelectFilter name="sort" allLabel="Sort: name" options={[{ value: "recent", label: "Sort: newest" }]} />
      </FilterBar>
      <Card>
        {guests.length === 0 ? (
          <EmptyState icon={Users} title={term || sp.status ? "No guests match" : "No guests yet"} description={term ? "Try another search." : "Guests you add or book appear here."}
            action={!term && <ButtonLink href="/guests/new"><Plus /> Add guest</ButtonLink>} />
        ) : (
          <Table>
            <thead><tr><Th>Name</Th><Th>Phone</Th><Th>Email</Th><Th>Country</Th><Th>Stays</Th><Th>Latest stay</Th></tr></thead>
            <tbody>
              {guests.map((g) => {
                const latest = [...g.stays].sort((a, b) => b.arrival_date.localeCompare(a.arrival_date))[0];
                return (
                  <tr key={g.id} className="hover:bg-navy-50/40">
                    <Td><Link href={`/guests/${g.id}`} className="font-medium text-navy-950 hover:text-ocean-700">{g.full_name}</Link>{g.vip && <VipChip className="ml-1.5" />}</Td>
                    <Td><a href={`tel:${g.phone}`} className="hover:text-ocean-700">{g.phone}</a></Td>
                    <Td className="max-w-48 truncate">{g.email ?? "—"}</Td>
                    <Td>{g.country ?? "—"}</Td>
                    <Td className="tabular-nums">{g.stays.length}</Td>
                    <Td>{latest ? <span className="flex items-center gap-2"><StayStatusBadge status={latest.status} /><span className="text-xs text-navy-500">{formatDate(latest.arrival_date)}</span></span> : "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-navy-500">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <ButtonLink variant="secondary" size="sm" href={`/guests?${new URLSearchParams({ ...(sp as Record<string, string>), page: String(page - 1) })}`}>Previous</ButtonLink>}
            {page < pages && <ButtonLink variant="secondary" size="sm" href={`/guests?${new URLSearchParams({ ...(sp as Record<string, string>), page: String(page + 1) })}`}>Next</ButtonLink>}
          </div>
        </div>
      )}
    </>
  );
}
