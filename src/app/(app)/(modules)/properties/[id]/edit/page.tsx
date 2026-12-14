import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { PropertyForm } from "@/components/properties/property-form";
import { saveProperty } from "@/lib/actions/properties";
import { BackLink } from "@/components/ui/back-link";
import { isUuid } from "@/lib/utils";
import type { Property } from "@/lib/types";

export const metadata: Metadata = { title: "Edit property" };

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("properties").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const property = data as Property;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Edit ${property.name}`} back={<BackLink href={`/properties/${id}`}>{property.name}</BackLink>} />
      <Card><CardBody><PropertyForm property={property} action={saveProperty.bind(null, id)} cancelHref={`/properties/${id}`} /></CardBody></Card>
    </div>
  );
}
