import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProperties } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { RoomForm } from "@/components/rooms/room-form";
import { saveRoom } from "@/lib/actions/rooms";

export const metadata: Metadata = { title: "Add room" };

export default async function NewRoomPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { property } = await searchParams;
  const props = await getProperties();
  if (!props.length) redirect("/properties/new");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add room" back={<BackLink href="/rooms">Rooms</BackLink>} />
      <Card><CardBody><RoomForm properties={props} defaultPropertyId={property} action={saveRoom.bind(null, null)} cancelHref="/rooms" /></CardBody></Card>
    </div>
  );
}
