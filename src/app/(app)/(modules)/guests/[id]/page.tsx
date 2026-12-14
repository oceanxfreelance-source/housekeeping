import type { Metadata } from "next";
import { VipChip } from "@/components/rooms/room-flags";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Mail, Pencil, Phone, Trash2, ClipboardList } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, DescriptionList, EmptyState, Table, Th, Td, StatCard } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { ActionButton } from "@/components/ui/action-button";
import { StayStatusBadge } from "@/components/ui/status";
import { StayActions } from "@/components/stays/stay-actions";
import { deleteGuest } from "@/lib/actions/guests";
import { STAY_SELECT, type StayRow } from "@/lib/queries";
import { formatDate, formatDateTime, nights, todayIn } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import { BedDouble, Moon } from "lucide-react";
import type { Guest } from "@/lib/types";

export const metadata: Metadata = { title: "Guest profile" };

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data }, { data: stays }, props] = await Promise.all([
    supabase.from("guests").select("*").eq("id", id).maybeSingle(),
    supabase.from("stays").select(STAY_SELECT).eq("guest_id", id).order("arrival_date", { ascending: false }),
    getProperties(),
  ]);
  if (!data) notFound();
  const g = data as Guest;
  const list = (stays as StayRow[]) ?? [];
  const auto = new Map(props.map((p) => [p.id, p.auto_create_cleaning_task]));
  const completed = list.filter((s) => s.status === "checked_out");
  const totalNights = completed.reduce((a, s) => a + nights(s.arrival_date, s.actual_checkout_at?.slice(0, 10) ?? s.expected_checkout_date), 0);
  const active = list.filter((s) => s.status === "reserved" || s.status === "checked_in");

  return (
    <>
      <PageHeader
        back={<BackLink href="/guests">Guests</BackLink>}
        title={<span className="flex flex-wrap items-center gap-3">{g.full_name}{g.vip && <VipChip />}</span>}
        description={[g.country, `Guest since ${formatDate(g.created_at.slice(0, 10))}`].filter(Boolean).join(" · ")}
        actions={
          <>
            <ButtonLink href={`/stays/new?guest=${g.id}`} variant="accent"><CalendarPlus /> Assign to room</ButtonLink>
            <ButtonLink href={`/guests/${g.id}/edit`} variant="secondary"><Pencil /> Edit</ButtonLink>
            {list.length === 0 && (
              <ActionButton variant="outline-danger" action={deleteGuest.bind(null, g.id)} confirm={{ title: "Delete guest?", description: "This guest has no stays, so the record can be removed.", confirmLabel: "Delete", danger: true }}>
                <Trash2 /> Delete
              </ActionButton>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
        <StatCard label="Total stays" value={list.filter((s) => s.status !== "cancelled" && s.status !== "no_show").length} icon={ClipboardList} />
        <StatCard label="Nights stayed" value={totalNights} icon={Moon} tone="violet" />
        <StatCard label="Active / upcoming" value={active.length} icon={BedDouble} tone="blue" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Contact" />
          <CardBody>
            <DescriptionList className="sm:grid-cols-1" items={[
              { label: "Phone", value: <a href={`tel:${g.phone}`} className="inline-flex items-center gap-1.5 text-ocean-700"><Phone className="size-3.5" />{g.phone}</a> },
              { label: "Email", value: g.email && <a href={`mailto:${g.email}`} className="inline-flex items-center gap-1.5 break-all text-ocean-700"><Mail className="size-3.5 shrink-0" />{g.email}</a> },
              { label: "Country", value: g.country },
              { label: "Notes", value: g.notes && <span className="whitespace-pre-line">{g.notes}</span> },
            ]} />
          </CardBody>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          {active.map((s) => (
            <Card key={s.id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-2 font-semibold"><Link href={`/stays/${s.id}`} className="hover:text-ocean-700">Room {s.room.room_number} · {s.property.name}</Link><StayStatusBadge status={s.status} /></p>
                  <p className="mt-1 text-sm text-navy-500">{formatDate(s.arrival_date)} → {formatDate(s.expected_checkout_date)} · {s.number_of_guests} guest(s)</p>
                </div>
                <StayActions stay={s} today={todayIn(s.property.timezone)} autoCreateTask={auto.get(s.property_id) ?? true} size="sm" compact />
              </div>
            </Card>
          ))}
          <Card>
            <CardHeader title="Stay history" description="All stays, including cancelled ones" />
            {list.length === 0 ? <EmptyState icon={ClipboardList} title="No stays yet" action={<ButtonLink href={`/stays/new?guest=${g.id}`}>Assign to a room</ButtonLink>} /> : (
              <Table>
                <thead><tr><Th>Room</Th><Th>Status</Th><Th>Arrival</Th><Th>Checked in</Th><Th>Expected out</Th><Th>Actual out</Th></tr></thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id} className="hover:bg-navy-50/40">
                      <Td><Link href={`/stays/${s.id}`} className="font-medium hover:text-ocean-700">{s.room.room_number}</Link><span className="block text-xs text-navy-500">{s.property.name}</span></Td>
                      <Td><StayStatusBadge status={s.status} /></Td>
                      <Td>{formatDate(s.arrival_date)}</Td>
                      <Td>{formatDateTime(s.checked_in_at, s.property.timezone)}</Td>
                      <Td>{formatDate(s.expected_checkout_date)}</Td>
                      <Td>{formatDateTime(s.actual_checkout_at, s.property.timezone)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
