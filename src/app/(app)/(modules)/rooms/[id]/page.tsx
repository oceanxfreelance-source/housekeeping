import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, CalendarClock, History, Pencil, Plus, ShieldAlert, SprayCan, Trash2, UserPlus, Wrench } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, DescriptionList, EmptyState, Table, Th, Td, Alert } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { ActionButton } from "@/components/ui/action-button";
import { DialogButton } from "@/components/ui/dialog-button";
import { LinkTabs } from "@/components/ui/tabs";
import { MaintenanceBadge, PriorityBadge, RoomStatusBadge, StayStatusBadge, TaskStatusBadge } from "@/components/ui/status";
import { CheckInButton, CheckOutButton, ChangeDepartureButton } from "@/components/stays/stay-actions";
import { TaskActions } from "@/components/housekeeping/task-actions";
import { OverrideForm } from "@/components/rooms/override-form";
import { MaintenanceForm } from "@/components/rooms/maintenance-form";
import { ActivityList } from "@/components/rooms/activity-list";
import { deleteRoom, setOutOfService } from "@/lib/actions/rooms";
import { regenerateRoomQr, setRoomFlag } from "@/lib/actions/requests";
import { RoomFlags } from "@/components/rooms/room-flags";
import { DesignationPicker } from "@/components/rooms/designation-picker";
import { BellRing, MoonStar, QrCode, RefreshCw, Tag } from "lucide-react";
import { resolveMaintenance } from "@/lib/actions/maintenance";
import { ROOM_DESIGNATION, ROOM_STATUS, TASK_TYPE } from "@/lib/constants";
import { STAY_SELECT, TASK_SELECT, type StayRow, type TaskRow } from "@/lib/queries";
import { formatDate, formatDateTime, formatDuration, nights } from "@/lib/format";
import { isUuid } from "@/lib/utils";
import type { ActivityEntry, MaintenanceRecord, RoomOverview } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Room" };
  const supabase = await createClient();
  const { data } = await supabase.from("rooms").select("room_number").eq("id", id).maybeSingle();
  return { title: data ? `Room ${data.room_number}` : "Room" };
}

export default async function RoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("room_overview").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const room = data as RoomOverview;
  const [{ data: stays }, { data: tasks }, { data: maint }, { data: activity }, { data: prop }] = await Promise.all([
    supabase.from("stays").select(STAY_SELECT).eq("room_id", id).order("arrival_date", { ascending: false }).limit(100),
    supabase.from("housekeeping_tasks").select(TASK_SELECT).eq("room_id", id).order("scheduled_date", { ascending: false }).order("created_at", { ascending: false }).limit(100),
    supabase.from("maintenance_records").select("*").eq("room_id", id).order("reported_at", { ascending: false }),
    supabase.from("activity_log").select("*").eq("room_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("properties").select("auto_create_cleaning_task").eq("id", room.property_id).single(),
  ]);
  const stayList = (stays as StayRow[]) ?? [];
  const taskList = (tasks as TaskRow[]) ?? [];
  const maintList = (maint as MaintenanceRecord[]) ?? [];
  const tz = room.timezone;
  const current = stayList.find((s) => s.status === "checked_in");
  const next = stayList.filter((s) => s.status === "reserved" && s.expected_checkout_date > room.local_today).sort((a, b) => a.arrival_date.localeCompare(b.arrival_date))[0];
  const lastCheckout = stayList.filter((s) => s.actual_checkout_at).sort((a, b) => b.actual_checkout_at!.localeCompare(a.actual_checkout_at!))[0];
  const openTask = taskList.find((t) => t.status === "in_progress") ?? taskList.find((t) => t.status === "pending");
  const autoTask = prop?.auto_create_cleaning_task ?? true;
  const openMaint = maintList.filter((m) => m.status !== "resolved");

  return (
    <>
      <PageHeader
        back={<BackLink href="/rooms">Rooms</BackLink>}
        title={<span className="flex flex-wrap items-center gap-3">Room {room.room_number}<RoomStatusBadge status={room.status} /><RoomFlags dnd={room.dnd} makeUp={room.make_up_requested} vip={room.current_guest_vip} /></span>}
        description={<><Link href={`/properties/${room.property_id}`} className="hover:text-navy-800">{room.property_name}</Link>{room.name ? ` · ${room.name}` : ""} · {room.room_type} · sleeps {room.capacity}</>}
        actions={
          <>
            <ButtonLink href={`/rooms/${id}/edit`} variant="secondary"><Pencil /> Edit room</ButtonLink>
            <ActionButton variant="outline-danger" action={deleteRoom.bind(null, id)}
              confirm={{ title: `Delete room ${room.room_number}?`, description: "This permanently deletes the room together with its stays, cleaning history and maintenance records. Consider marking it out of service instead.", confirmLabel: "Delete room", danger: true }}>
              <Trash2 /> Delete
            </ActionButton>
          </>
        }
      />

      <Card className="mb-6 p-4">
        <p className="mb-3 text-xs font-semibold tracking-wide text-navy-400 uppercase">Quick actions</p>
        <div className="flex flex-wrap gap-2">
          {next && next.arrival_date <= room.local_today && !current && <CheckInButton stayId={next.id} label={`Check in ${next.guest.full_name.split(" ")[0]}`} />}
          {current && <CheckOutButton stayId={current.id} autoCreateTask={autoTask} />}
          {current && <ChangeDepartureButton stayId={current.id} current={current.expected_checkout_date} arrival={current.arrival_date} />}
          <ButtonLink href={`/stays/new?room=${id}`} variant="secondary"><UserPlus /> Add guest</ButtonLink>
          {openTask ? <TaskActions task={openTask} compact /> : <ButtonLink href={`/housekeeping/new?room=${id}`} variant="secondary"><SprayCan /> Create cleaning task</ButtonLink>}
          <DialogButton variant="secondary" title={`Override status of room ${room.room_number}`} label={<><ShieldAlert /> Override status</>}>
            <OverrideForm roomId={id} current={room.housekeeping_status} />
          </DialogButton>
          <ActionButton variant={room.dnd ? "primary" : "secondary"} action={setRoomFlag.bind(null, id, "dnd", !room.dnd)}>
            <MoonStar /> {room.dnd ? "Turn off Do Not Disturb" : "Do Not Disturb"}
          </ActionButton>
          <ActionButton variant={room.make_up_requested ? "primary" : "secondary"} action={setRoomFlag.bind(null, id, "make_up_requested", !room.make_up_requested)}>
            <SprayCan /> {room.make_up_requested ? "Clear Make Up Room" : "Make Up Room"}
          </ActionButton>
          <DialogButton variant="secondary" title={`Villa designation for room ${room.room_number}`} description="Standby, Show, Audit and Shutdown villas get their own tiles on the dashboard while they are empty." label={<><Tag /> {room.designation ? ROOM_DESIGNATION[room.designation].label : "Standby / Show / Audit / Shutdown"}</>}>
            <DesignationPicker roomId={id} current={room.designation ?? null} />
          </DialogButton>
          <ActionButton variant="secondary" action={setOutOfService.bind(null, id, !room.out_of_service)}
            confirm={room.out_of_service ? undefined : { title: "Mark room out of order?", description: "The room is shown as Out of order (OOO) and cannot be checked in or cleaned until returned to service." }}>
            <Wrench /> {room.out_of_service ? "Return to service" : "Mark out of order"}
          </ActionButton>
          <ButtonLink href={`/rooms/${id}?tab=history`} variant="ghost"><History /> View history</ButtonLink>
        </div>
      </Card>

      <LinkTabs active={tab} tabs={[
        { key: "overview", label: "Overview", href: `/rooms/${id}` },
        { key: "cleaning", label: "Cleaning history", href: `/rooms/${id}?tab=cleaning`, count: taskList.length },
        { key: "guests", label: "Guest history", href: `/rooms/${id}?tab=guests`, count: stayList.length },
        { key: "maintenance", label: "Maintenance", href: `/rooms/${id}?tab=maintenance`, count: openMaint.length || undefined },
        { key: "history", label: "Activity", href: `/rooms/${id}?tab=history` },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader title="Current guest" icon={<BedDouble />} action={current && <StayStatusBadge status={current.status} />} />
              <CardBody>
                {current ? (
                  <>
                    {room.is_overstay && <Alert tone="warning" className="mb-4">Expected check-out was {formatDate(current.expected_checkout_date)}. Check the guest out or change the departure date.</Alert>}
                    <DescriptionList items={[
                      { label: "Guest", value: <Link className="font-medium text-ocean-700 hover:underline" href={`/guests/${current.guest.id}`}>{current.guest.full_name}</Link> },
                      { label: "Guests in room", value: current.number_of_guests },
                      { label: "Arrival date", value: formatDate(current.arrival_date) },
                      { label: "Checked in", value: formatDateTime(current.checked_in_at, tz) },
                      { label: "Expected check-out", value: <>{formatDate(current.expected_checkout_date)} <span className="text-navy-400">({nights(current.arrival_date, current.expected_checkout_date)} nights)</span></> },
                      { label: "Actual check-out", value: "Not checked out yet" },
                    ]} />
                    <Link href={`/stays/${current.id}`} className="mt-4 inline-block text-sm font-medium text-ocean-700 hover:underline">Open stay →</Link>
                  </>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm text-navy-500">No guest is checked in.</p>
                    {lastCheckout && (
                      <DescriptionList items={[
                        { label: "Last guest", value: <Link className="text-ocean-700 hover:underline" href={`/stays/${lastCheckout.id}`}>{lastCheckout.guest.full_name}</Link> },
                        { label: "Actual check-out", value: formatDateTime(lastCheckout.actual_checkout_at, tz) },
                      ]} />
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Next arrival" icon={<CalendarClock />} />
              <CardBody>
                {next ? (
                  <DescriptionList items={[
                    { label: "Guest", value: <Link className="font-medium text-ocean-700 hover:underline" href={`/stays/${next.id}`}>{next.guest.full_name}</Link> },
                    { label: "Arrival", value: formatDate(next.arrival_date) },
                    { label: "Expected check-out", value: formatDate(next.expected_checkout_date) },
                    { label: "Guests", value: next.number_of_guests },
                  ]} />
                ) : <p className="text-sm text-navy-500">No upcoming reservations. <Link href={`/stays/new?room=${id}`} className="font-medium text-ocean-700 hover:underline">Add one</Link></p>}
              </CardBody>
            </Card>
          </div>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Room information" />
              <CardBody>
                <DescriptionList className="sm:grid-cols-1" items={[
                  { label: "Status", value: <span className="flex flex-col items-start gap-1"><RoomStatusBadge status={room.status} /><span className="text-xs text-navy-500">{ROOM_STATUS[room.status].description}</span></span> },
                  { label: "Housekeeping updated", value: formatDateTime(room.housekeeping_updated_at, tz) },
                  { label: "Description", value: room.description },
                  { label: "Special notes", value: room.notes && <span className="whitespace-pre-line">{room.notes}</span> },
                  { label: "Maintenance notes", value: room.maintenance_notes && <span className="whitespace-pre-line">{room.maintenance_notes}</span> },
                ]} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Guest service" icon={<BellRing />} />
              <CardBody className="space-y-3 text-sm">
                <p className="text-navy-600">
                  {room.open_requests > 0
                    ? <Link href="/requests" className="font-medium text-rose-700 hover:underline">{room.open_requests} open request{room.open_requests === 1 ? "" : "s"} →</Link>
                    : "No open guest requests."}
                </p>
                <p className="text-xs text-navy-500">Guests scan this room&apos;s QR code to ask for towels, cleaning or repairs, and to switch on Do Not Disturb.</p>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink size="sm" variant="secondary" href={`/rooms/qr?room=${id}`}><QrCode />Print QR code</ButtonLink>
                  <ActionButton size="sm" variant="ghost" action={regenerateRoomQr.bind(null, id)}
                    confirm={{ title: "Create a new QR code?", description: "The current printed code for this room stops working immediately. Use this if the code was shared outside the room.", confirmLabel: "Create new code" }}>
                    <RefreshCw />New code
                  </ActionButton>
                </div>
              </CardBody>
            </Card>
            {openMaint.length > 0 && (
              <Alert tone="warning" title={`${openMaint.length} open maintenance issue${openMaint.length > 1 ? "s" : ""}`}>
                {openMaint.map((m) => m.title).join(", ")}
              </Alert>
            )}
          </div>
        </div>
      )}

      {tab === "cleaning" && (
        <Card>
          <CardHeader title="Cleaning history" action={<ButtonLink size="sm" href={`/housekeeping/new?room=${id}`}><Plus /> New task</ButtonLink>} />
          {taskList.length === 0 ? <EmptyState icon={SprayCan} title="No cleaning tasks yet" /> : (
            <Table>
              <thead><tr><Th>Date</Th><Th>Type</Th><Th>Status</Th><Th>Assigned</Th><Th>Started</Th><Th>Finished</Th><Th>Duration</Th><Th /></tr></thead>
              <tbody>
                {taskList.map((t) => (
                  <tr key={t.id}>
                    <Td><Link href={`/housekeeping/${t.id}`} className="font-medium text-navy-900 hover:text-ocean-700">{formatDate(t.scheduled_date)}</Link></Td>
                    <Td>{TASK_TYPE[t.task_type]} <PriorityBadge priority={t.priority} /></Td>
                    <Td><TaskStatusBadge status={t.status} skipReason={t.skip_reason} /></Td>
                    <Td>{t.assigned_to ?? "—"}</Td>
                    <Td>{formatDateTime(t.started_at, tz)}</Td>
                    <Td>{formatDateTime(t.completed_at, tz)}</Td>
                    <Td className="tabular-nums">{formatDuration(t.duration_seconds)}</Td>
                    <Td><TaskActions task={t} size="sm" compact /></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "guests" && (
        <Card>
          <CardHeader title="Guest history" action={<ButtonLink size="sm" href={`/stays/new?room=${id}`}><Plus /> New stay</ButtonLink>} />
          {stayList.length === 0 ? <EmptyState icon={UserPlus} title="No guests have stayed in this room yet" /> : (
            <Table>
              <thead><tr><Th>Guest</Th><Th>Status</Th><Th>Arrival</Th><Th>Checked in</Th><Th>Expected out</Th><Th>Actual out</Th></tr></thead>
              <tbody>
                {stayList.map((s) => (
                  <tr key={s.id}>
                    <Td><Link href={`/stays/${s.id}`} className="font-medium text-navy-900 hover:text-ocean-700">{s.guest.full_name}</Link></Td>
                    <Td><StayStatusBadge status={s.status} /></Td>
                    <Td>{formatDate(s.arrival_date)}</Td>
                    <Td>{formatDateTime(s.checked_in_at, tz)}</Td>
                    <Td>{formatDate(s.expected_checkout_date)}</Td>
                    <Td>{formatDateTime(s.actual_checkout_at, tz)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "maintenance" && (
        <Card>
          <CardHeader title="Maintenance records" action={
            <DialogButton size="lg" buttonSize="sm" title="Report maintenance issue" label={<><Plus /> Report issue</>}>
              <MaintenanceForm rooms={[{ id, label: room.room_number }]} roomId={id} />
            </DialogButton>
          } />
          {maintList.length === 0 ? <EmptyState icon={Wrench} title="No maintenance records" /> : (
            <ul className="divide-y divide-navy-50">
              {maintList.map((m) => (
                <li key={m.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-navy-900">{m.title}<MaintenanceBadge status={m.status} /><PriorityBadge priority={m.priority} /></p>
                    {m.description && <p className="mt-1 text-sm whitespace-pre-line text-navy-600">{m.description}</p>}
                    {m.resolution_notes && <p className="mt-1 text-sm text-emerald-700">Resolution: {m.resolution_notes}</p>}
                    <p className="mt-1 text-xs text-navy-400">Reported {formatDateTime(m.reported_at, tz)}{m.resolved_at ? ` · resolved ${formatDateTime(m.resolved_at, tz)}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <DialogButton variant="secondary" buttonSize="sm" title="Edit maintenance record" label={<><Pencil /> Edit</>}>
                      <MaintenanceForm rooms={[{ id, label: room.room_number }]} record={m} />
                    </DialogButton>
                    {m.status !== "resolved" && <ActionButton size="sm" variant="accent" action={resolveMaintenance.bind(null, m.id, true)}>Resolve</ActionButton>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "history" && (
        <Card>
          <CardHeader title="Activity history" description="Room, guest and housekeeping changes" />
          <ActivityList items={(activity as ActivityEntry[]) ?? []} tz={tz} />
        </Card>
      )}
    </>
  );
}
