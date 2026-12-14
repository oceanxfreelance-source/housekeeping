import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { RoomForm } from "@/components/rooms/room-form";
import { saveRoom } from "@/lib/actions/rooms";
import { isUuid } from "@/lib/utils";
import type { Room } from "@/lib/types";

export const metadata: Metadata = { title: "Edit room" };

export default async function EditRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data }, props] = await Promise.all([supabase.from("rooms").select("*").eq("id", id).maybeSingle(), getProperties()]);
  if (!data) notFound();
  const room = data as Room;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Edit room ${room.room_number}`} back={<BackLink href={`/rooms/${id}`}>Room {room.room_number}</BackLink>} />
      <Card><CardBody><RoomForm room={room} properties={props} action={saveRoom.bind(null, id)} cancelHref={`/rooms/${id}`} /></CardBody></Card>
    </div>
  );
}
