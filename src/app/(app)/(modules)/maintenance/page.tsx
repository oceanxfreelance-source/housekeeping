import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Wrench } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, EmptyState, Table, Th, Td } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { DialogButton } from "@/components/ui/dialog-button";
import { ActionButton } from "@/components/ui/action-button";
import { FilterBar, SelectFilter } from "@/components/ui/filters";
import { MaintenanceBadge, PriorityBadge } from "@/components/ui/status";
import { MaintenanceForm } from "@/components/rooms/maintenance-form";
import { deleteMaintenance, resolveMaintenance } from "@/lib/actions/maintenance";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import { Pencil, Trash2 } from "lucide-react";
import type { MaintenanceRecord } from "@/lib/types";

export const metadata: Metadata = { title: "Maintenance" };

type Row = MaintenanceRecord & { room: { id: string; room_number: string }; property: { name: string; timezone: string } };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const props = await getProperties();
  const supabase = await createClient();
  let q = supabase.from("maintenance_records")
    .select("*, room:rooms!maintenance_records_room_id_owner_id_fkey(id,room_number), property:properties!maintenance_records_property_id_owner_id_fkey(name,timezone)")
    .order("reported_at", { ascending: false }).limit(300);
  const status = sp.status ?? "unresolved";
  if (status === "unresolved") q = q.neq("status", "resolved");
  else if (status !== "all") q = q.eq("status", status);
  if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  const [{ data }, { data: rooms }] = await Promise.all([
    q,
    supabase.from("room_overview").select("id,room_number,property_name").order("property_name").order("room_number"),
  ]);
  const list = (data as Row[]) ?? [];
  const roomOpts = ((rooms as { id: string; room_number: string; property_name: string }[]) ?? []).map((r) => ({ id: r.id, label: `${r.room_number} · ${r.property_name}` }));

  return (
    <>
      <PageHeader title="Maintenance" description="Issues reported for rooms"
        actions={roomOpts.length > 0 && <DialogButton title="Report maintenance issue" label={<><Plus /> Report issue</>}><MaintenanceForm rooms={roomOpts} /></DialogButton>} />
      <FilterBar>
        <SelectFilter name="status" allLabel="Unresolved" options={[{ value: "open", label: "Open" }, { value: "in_progress", label: "In progress" }, { value: "resolved", label: "Resolved" }, { value: "all", label: "All records" }]} />
        {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
      </FilterBar>
      <Card>
        {list.length === 0 ? <EmptyState icon={Wrench} title="No maintenance issues" description="Everything is in working order." /> : (
          <Table>
            <thead><tr><Th>Issue</Th><Th>Room</Th><Th>Status</Th><Th>Reported</Th><Th>Resolved</Th><Th /></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <Td><p className="font-medium text-navy-900">{m.title} <PriorityBadge priority={m.priority} /></p>{m.description && <p className="line-clamp-1 text-xs text-navy-500">{m.description}</p>}</Td>
                  <Td><Link href={`/rooms/${m.room.id}?tab=maintenance`} className="hover:text-ocean-700">{m.room.room_number}</Link><span className="block text-xs text-navy-500">{m.property.name}</span></Td>
                  <Td><MaintenanceBadge status={m.status} /></Td>
                  <Td>{formatDateTime(m.reported_at, m.property.timezone)}</Td>
                  <Td>{formatDateTime(m.resolved_at, m.property.timezone)}</Td>
                  <Td>
                    <div className="flex justify-end gap-1.5">
                      {m.status !== "resolved" && <ActionButton size="sm" variant="accent" action={resolveMaintenance.bind(null, m.id, true)}>Resolve</ActionButton>}
                      <DialogButton variant="ghost" buttonSize="sm" title="Edit maintenance record" label={<Pencil />} aria-label="Edit"><MaintenanceForm rooms={roomOpts} record={m} /></DialogButton>
                      <ActionButton size="sm" variant="ghost" aria-label="Delete" action={deleteMaintenance.bind(null, m.id)} confirm={{ title: "Delete this record?", confirmLabel: "Delete", danger: true }}><Trash2 /></ActionButton>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
