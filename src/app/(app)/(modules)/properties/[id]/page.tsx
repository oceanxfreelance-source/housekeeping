import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, DescriptionList, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { ActionButton } from "@/components/ui/action-button";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { RoomCard } from "@/components/rooms/room-card";
import { LinkTabs } from "@/components/ui/tabs";
import { deleteProperty } from "@/lib/actions/properties";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import { BedDouble } from "lucide-react";
import type { Property, RoomOverview } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Property" };
  const supabase = await createClient();
  const { data } = await supabase.from("properties").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Property" };
}

export default async function PropertyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data }, { data: rooms }] = await Promise.all([
    supabase.from("properties").select("*").eq("id", id).maybeSingle(),
    supabase.from("room_overview").select("*").eq("property_id", id).order("room_number"),
  ]);
  if (!data) notFound();
  const p = data as Property;
  const roomList = (rooms as RoomOverview[]) ?? [];

  return (
    <>
      <PageHeader
        back={<BackLink href="/properties">Properties</BackLink>}
        title={p.name}
        description={p.address ?? undefined}
        actions={
          <>
            <ButtonLink href={`/rooms/new?property=${p.id}`} variant="accent"><Plus /> Add room</ButtonLink>
            <ButtonLink href={`/properties/${p.id}/edit`} variant="secondary"><Pencil /> Edit</ButtonLink>
            <ActionButton variant="outline-danger" action={deleteProperty.bind(null, p.id)}
              confirm={{ title: `Delete ${p.name}?`, description: `This permanently deletes the property, its ${roomList.length} rooms, and all of their stays, cleaning history and maintenance records. Guest profiles are kept. This cannot be undone.`, confirmLabel: "Delete property", danger: true }}>
              <Trash2 /> Delete
            </ActionButton>
          </>
        }
      />
      <LinkTabs active={tab} tabs={[
        { key: "overview", label: "Dashboard", href: `/properties/${p.id}` },
        { key: "rooms", label: "Rooms", href: `/properties/${p.id}?tab=rooms`, count: roomList.length },
        { key: "details", label: "Details", href: `/properties/${p.id}?tab=details` },
      ]} />
      {tab === "overview" && <DashboardView propertyId={p.id} />}
      {tab === "rooms" && (
        roomList.length === 0 ? (
          <Card><EmptyState icon={BedDouble} title="No rooms yet" description="Add rooms to this property to start tracking occupancy." action={<ButtonLink href={`/rooms/new?property=${p.id}`}><Plus /> Add room</ButtonLink>} /></Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{roomList.map((r) => <RoomCard key={r.id} room={r} />)}</div>
        )
      )}
      {tab === "details" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Property information" />
            <CardBody>
              <DescriptionList items={[
                { label: "Name", value: p.name },
                { label: "Address", value: p.address && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5 text-navy-400" />{p.address}</span> },
                { label: "Contact number", value: p.contact_number && <a className="inline-flex items-center gap-1 text-ocean-700" href={`tel:${p.contact_number}`}><Phone className="size-3.5" />{p.contact_number}</a> },
                { label: "Timezone", value: p.timezone },
                { label: "Check-in / check-out", value: <span className="inline-flex items-center gap-1"><Clock className="size-3.5 text-navy-400" />{p.checkin_time.slice(0, 5)} / {p.checkout_time.slice(0, 5)}</span> },
                { label: "Auto cleaning task on check-out", value: p.auto_create_cleaning_task ? "Yes" : "No" },
                { label: "Created", value: formatDate(p.created_at.slice(0, 10)) },
              ]} />
              {p.description && <div className="mt-6"><p className="text-xs font-medium tracking-wide text-navy-400 uppercase">Description</p><p className="mt-1 text-sm whitespace-pre-line">{p.description}</p></div>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Notes" />
            <CardBody><p className="text-sm whitespace-pre-line text-navy-700">{p.notes || "No notes yet."}</p></CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
