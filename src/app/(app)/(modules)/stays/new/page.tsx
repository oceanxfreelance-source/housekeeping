import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { StayForm } from "@/components/stays/stay-form";
import { saveStay } from "@/lib/actions/stays";
import { getFormOptions } from "@/lib/queries";

export const metadata: Metadata = { title: "New stay" };

export default async function NewStayPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const opts = await getFormOptions();
  if (!opts.properties.length) redirect("/properties/new");
  if (!opts.rooms.length) redirect("/rooms/new");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New stay" description="Assign a guest to a room. Overlapping bookings for the same room are prevented automatically." back={<BackLink href="/stays">Stays</BackLink>} />
      <Card><CardBody>
        <StayForm rooms={opts.rooms} properties={opts.properties} guests={opts.guests}
          defaults={{ room_id: sp.room, guest_id: sp.guest, arrival_date: sp.date }}
          action={saveStay.bind(null, null)} cancelHref="/stays" />
      </CardBody></Card>
    </div>
  );
}
