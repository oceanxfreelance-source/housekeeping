import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Building2, Search, User } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { FilterBar, SearchFilter } from "@/components/ui/filters";
import { RoomStatusBadge } from "@/components/ui/status";
import { quickSearch } from "@/lib/actions/search";
import type { RoomStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const r = q.trim() ? await quickSearch(q, 50) : null;
  const total = r ? r.rooms.length + r.guests.length + r.properties.length : 0;
  return (
    <>
      <PageHeader title="Search" description={r ? `${total} result${total === 1 ? "" : "s"} for “${q}”` : "Search room numbers, guest names and properties"} />
      <FilterBar><SearchFilter placeholder="Search everything…" className="sm:max-w-md" /></FilterBar>
      {!r ? (
        <Card><EmptyState icon={Search} title="Start typing to search" /></Card>
      ) : total === 0 ? (
        <Card><EmptyState icon={Search} title="No results" description="Check the spelling or try fewer letters." /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Section title="Rooms" icon={<BedDouble />} empty={!r.rooms.length}>
            {r.rooms.map((x) => (
              <Link key={x.id} href={`/rooms/${x.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-navy-50/50">
                <span><span className="font-medium">Room {x.room_number}</span>{x.name && <span className="text-navy-500"> · {x.name}</span>}<span className="block text-xs text-navy-500">{x.property_name}</span></span>
                <RoomStatusBadge status={x.status as RoomStatus} />
              </Link>
            ))}
          </Section>
          <Section title="Guests" icon={<User />} empty={!r.guests.length}>
            {r.guests.map((x) => (
              <Link key={x.id} href={`/guests/${x.id}`} className="block px-5 py-3 hover:bg-navy-50/50">
                <span className="font-medium">{x.full_name}</span><span className="block text-xs text-navy-500">{x.phone}{x.email ? ` · ${x.email}` : ""}</span>
              </Link>
            ))}
          </Section>
          <Section title="Properties" icon={<Building2 />} empty={!r.properties.length}>
            {r.properties.map((x) => (
              <Link key={x.id} href={`/properties/${x.id}`} className="block px-5 py-3 hover:bg-navy-50/50">
                <span className="font-medium">{x.name}</span>{x.address && <span className="block text-xs text-navy-500">{x.address}</span>}
              </Link>
            ))}
          </Section>
        </div>
      )}
    </>
  );
}

function Section({ title, icon, empty, children }: { title: string; icon: React.ReactNode; empty: boolean; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} icon={icon} />
      {empty ? <p className="px-5 py-6 text-sm text-navy-400">No matching {title.toLowerCase()}.</p> : <div className="divide-y divide-navy-50">{children}</div>}
    </Card>
  );
}
