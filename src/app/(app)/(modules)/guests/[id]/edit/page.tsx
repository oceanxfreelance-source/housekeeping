import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { GuestForm } from "@/components/guests/guest-form";
import { saveGuest } from "@/lib/actions/guests";
import { isUuid } from "@/lib/utils";
import type { Guest } from "@/lib/types";

export const metadata: Metadata = { title: "Edit guest" };

export default async function EditGuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("guests").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const g = data as Guest;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Edit ${g.full_name}`} back={<BackLink href={`/guests/${id}`}>{g.full_name}</BackLink>} />
      <Card><CardBody><GuestForm guest={g} action={saveGuest.bind(null, id)} cancelHref={`/guests/${id}`} /></CardBody></Card>
    </div>
  );
}
