import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { GuestForm } from "@/components/guests/guest-form";
import { saveGuest } from "@/lib/actions/guests";

export const metadata: Metadata = { title: "Add guest" };

export default async function NewGuestPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add guest" back={<BackLink href="/guests">Guests</BackLink>} />
      <Card><CardBody><GuestForm action={saveGuest.bind(null, null)} cancelHref="/guests" returnTo={room ? `/stays/new?room=${room}&guest={id}` : undefined} /></CardBody></Card>
    </div>
  );
}
