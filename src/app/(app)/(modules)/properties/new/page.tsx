import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { PropertyForm } from "@/components/properties/property-form";
import { saveProperty } from "@/lib/actions/properties";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Add property" };

export default function NewPropertyPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add property" back={<BackLink href="/properties">Properties</BackLink>} />
      <Card><CardBody><PropertyForm action={saveProperty.bind(null, null)} cancelHref="/properties" /></CardBody></Card>
    </div>
  );
}
