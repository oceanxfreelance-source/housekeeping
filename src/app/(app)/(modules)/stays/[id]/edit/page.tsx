import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Alert } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { StayForm } from "@/components/stays/stay-form";
import { saveStay } from "@/lib/actions/stays";
import { getFormOptions } from "@/lib/queries";
import { isUuid } from "@/lib/utils";
import type { Stay } from "@/lib/types";

export const metadata: Metadata = { title: "Edit stay" };

export default async function EditStayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data }, opts] = await Promise.all([supabase.from("stays").select("*").eq("id", id).maybeSingle(), getFormOptions()]);
  if (!data) notFound();
  const stay = data as Stay;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Edit stay" back={<BackLink href={`/stays/${id}`}>Stay</BackLink>} />
      {stay.status !== "reserved" && <Alert tone="info" className="mb-4">This guest has already checked in, so the room and arrival date are locked. You can still change the expected check-out date and details.</Alert>}
      <Card><CardBody>
        <StayForm stay={stay} rooms={opts.rooms} properties={opts.properties} guests={opts.guests} action={saveStay.bind(null, id)} cancelHref={`/stays/${id}`} />
      </CardBody></Card>
    </div>
  );
}
