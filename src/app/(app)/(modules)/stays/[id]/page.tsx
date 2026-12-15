import type { Metadata } from "next";
import { VipChip } from "@/components/rooms/room-flags";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, SprayCan, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, DescriptionList, Alert } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { ActionButton } from "@/components/ui/action-button";
import { StayStatusBadge, TaskStatusBadge } from "@/components/ui/status";
import { StayActions } from "@/components/stays/stay-actions";
import { ActivityList } from "@/components/rooms/activity-list";
import { deleteStay } from "@/lib/actions/stays";
import { STAY_SELECT, type StayRow } from "@/lib/queries";
import { TASK_TYPE } from "@/lib/constants";
import { formatDate, formatDateTime, formatDuration, nights, todayIn } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import type { ActivityEntry, HousekeepingTask } from "@/lib/types";

export const metadata: Metadata = { title: "Stay" };

export default async function StayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("stays").select(STAY_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const s = data as unknown as StayRow;
  const [{ data: tasks }, { data: activity }, { data: prop }] = await Promise.all([
    supabase.from("housekeeping_tasks").select("*").eq("stay_id", id).order("created_at", { ascending: false }),
    supabase.from("activity_log").select("*").eq("entity_type", "stay").eq("entity_id", id).order("created_at", { ascending: false }),
    supabase.from("properties").select("auto_create_cleaning_task").eq("id", s.property_id).single(),
  ]);
  const tz = s.property.timezone;
  const today = todayIn(tz);
  const overdue = s.status === "checked_in" && s.expected_checkout_date < today;

  return (
    <>
      <PageHeader
        back={<BackLink href="/stays">Stays</BackLink>}
        title={<span className="flex flex-wrap items-center gap-3">{s.guest.full_name}{s.guest.vip && <VipChip />}<StayStatusBadge status={s.status} /></span>}
        description={<>Room <Link href={`/rooms/${s.room.id}`} className="hover:text-navy-800">{s.room.room_number}</Link> · {s.property.name}</>}
        actions={
          <>
            {s.status !== "checked_out" && s.status !== "cancelled" && s.status !== "no_show" && <ButtonLink href={`/stays/${id}/edit`} variant="secondary"><Pencil /> Edit</ButtonLink>}
            {s.status !== "checked_in" && s.status !== "checked_out" && (
              <ActionButton variant="outline-danger" action={deleteStay.bind(null, id)} confirm={{ title: "Delete this reservation?", description: "Use Cancel instead if you want to keep a record of it.", confirmLabel: "Delete", danger: true }}>
                <Trash2 /> Delete
              </ActionButton>
            )}
          </>
        }
      />
      {overdue && <Alert tone="warning" className="mb-4">Expected check-out was {formatDate(s.expected_checkout_date)}. Check the guest out or change the departure date.</Alert>}
      {s.status === "reserved" && s.arrival_date > today && <Alert tone="info" className="mb-4">Arrives {formatDate(s.arrival_date)}. Check-in becomes available on the arrival date.</Alert>}
      <Card className="mb-6 p-4"><StayActions stay={s} today={today} autoCreateTask={prop?.auto_create_cleaning_task ?? true} /></Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Stay information" />
            <CardBody>
              <DescriptionList items={[
                { label: "Property", value: <Link href={`/properties/${s.property.id}`} className="text-ocean-700 hover:underline">{s.property.name}</Link> },
                { label: "Room", value: <Link href={`/rooms/${s.room.id}`} className="text-ocean-700 hover:underline">{s.room.room_number}{s.room.name ? ` · ${s.room.name}` : ""}</Link> },
                { label: "Number of guests", value: s.number_of_guests },
                { label: "Nights", value: nights(s.arrival_date, s.expected_checkout_date) },
                { label: "Arrival date", value: formatDate(s.arrival_date, { weekday: "short" }) },
                { label: "Check-in date & time", value: formatDateTime(s.checked_in_at, tz) },
                { label: "Expected check-out", value: formatDate(s.expected_checkout_date, { weekday: "short" }) },
                { label: "Actual check-out date & time", value: formatDateTime(s.actual_checkout_at, tz) },
                ...(s.cancelled_at ? [{ label: s.status === "no_show" ? "Marked no-show" : "Cancelled", value: formatDateTime(s.cancelled_at, tz) }] : []),
                { label: "Timezone", value: tz },
              ]} />
              {s.notes && <div className="mt-6"><p className="text-xs font-medium tracking-wide text-navy-400 uppercase">Notes</p><p className="mt-1 text-sm whitespace-pre-line">{s.notes}</p></div>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Cleaning tasks" icon={<SprayCan />} action={<ButtonLink size="sm" variant="secondary" href={`/housekeeping/new?room=${s.room.id}&stay=${id}`}>New task</ButtonLink>} />
            {(tasks as HousekeepingTask[] | null)?.length ? (
              <ul className="divide-y divide-navy-50">
                {(tasks as HousekeepingTask[]).map((t) => (
                  <li key={t.id}>
                    <Link href={`/housekeeping/${t.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-navy-50/50">
                      <span className="text-sm"><span className="font-medium">{TASK_TYPE[t.task_type]}</span> · {formatDate(t.scheduled_date)}{t.assigned_to ? ` · ${t.assigned_to}` : ""}</span>
                      <span className="flex items-center gap-2">{t.duration_seconds != null && <span className="text-xs text-navy-500">{formatDuration(t.duration_seconds)}</span>}<TaskStatusBadge status={t.status} skipReason={t.skip_reason} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-6 text-sm text-navy-400">No cleaning tasks linked to this stay.</p>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Guest" />
            <CardBody>
              <Link href={`/guests/${s.guest.id}`} className="font-medium text-ocean-700 hover:underline">{s.guest.full_name}</Link>
              <p className="mt-1 text-sm"><a href={`tel:${s.guest.phone}`}>{s.guest.phone}</a></p>
              {s.guest.email && <p className="text-sm break-all text-navy-600">{s.guest.email}</p>}
              {s.guest.country && <p className="text-sm text-navy-500">{s.guest.country}</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="History" />
            <ActivityList items={(activity as ActivityEntry[]) ?? []} tz={tz} />
          </Card>
        </div>
      </div>
    </>
  );
}
