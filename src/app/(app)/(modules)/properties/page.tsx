import Link from "next/link";
import type { Metadata } from "next";
import { Building2, MapPin, Phone, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FilterBar, SearchFilter } from "@/components/ui/filters";
import { searchTerm } from "@/lib/utils";
import type { Property, RoomStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Properties" };

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("properties").select("*").order("name");
  const term = q ? searchTerm(q) : "";
  if (term) query = query.or(`name.ilike.%${term}%,address.ilike.%${term}%`);
  const [{ data: props }, { data: rooms }] = await Promise.all([
    query,
    supabase.from("room_overview").select("property_id,status"),
  ]);
  const properties = (props as Property[]) ?? [];
  const stats = new Map<string, { total: number; occupied: number; dirty: number }>();
  for (const r of (rooms as { property_id: string; status: RoomStatus }[]) ?? []) {
    const s = stats.get(r.property_id) ?? { total: 0, occupied: 0, dirty: 0 };
    s.total++;
    if (r.status === "occupied" || r.status === "departure_today") s.occupied++;
    if (r.status === "cleaning_required") s.dirty++;
    stats.set(r.property_id, s);
  }

  return (
    <>
      <PageHeader
        title="Properties"
        description="Every room belongs to a property. Each property keeps its own timezone and preferences."
        actions={<ButtonLink href="/properties/new"><Plus /> Add property</ButtonLink>}
      />
      <FilterBar><SearchFilter placeholder="Search properties…" /></FilterBar>
      {properties.length === 0 ? (
        <Card>
          <EmptyState
            icon={Building2}
            title={term ? "No properties match your search" : "Add your first property"}
            description={term ? "Try a different search term." : "Create a property, then add its rooms to start tracking guests and housekeeping."}
            action={!term && <ButtonLink href="/properties/new"><Plus /> Add property</ButtonLink>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {properties.map((p) => {
            const s = stats.get(p.id) ?? { total: 0, occupied: 0, dirty: 0 };
            const pct = s.total ? Math.round((s.occupied / s.total) * 100) : 0;
            return (
              <Link key={p.id} href={`/properties/${p.id}`} className="group rounded-2xl bg-white p-5 shadow-card ring-1 ring-navy-100 transition hover:-translate-y-0.5 hover:shadow-lift">
                <div className="flex items-start gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ocean-500 to-navy-800 text-white">
                    <Building2 className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-navy-950 group-hover:text-ocean-700">{p.name}</h3>
                    {p.address && <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-navy-500"><MapPin className="size-3" />{p.address}</p>}
                    {p.contact_number && <p className="mt-0.5 flex items-center gap-1 text-xs text-navy-500"><Phone className="size-3" />{p.contact_number}</p>}
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-navy-50/70 py-2"><p className="text-lg font-semibold tabular-nums">{s.total}</p><p className="text-[11px] text-navy-500">Rooms</p></div>
                  <div className="rounded-xl bg-blue-50/70 py-2"><p className="text-lg font-semibold text-blue-700 tabular-nums">{s.occupied}</p><p className="text-[11px] text-navy-500">Occupied</p></div>
                  <div className="rounded-xl bg-rose-50/70 py-2"><p className="text-lg font-semibold text-rose-700 tabular-nums">{s.dirty}</p><p className="text-[11px] text-navy-500">To clean</p></div>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-navy-500"><span>Occupancy</span><span className="tabular-nums">{pct}%</span></div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100"><div className="h-full rounded-full bg-ocean-500" style={{ width: `${pct}%` }} /></div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
