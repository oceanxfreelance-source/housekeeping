import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/misc";
import { EmailForm } from "@/components/settings/forms";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Account" };

export default async function AccountSettings() {
  const p = await requireProfile();
  return (
    <>
      <Card>
        <CardHeader title="Account information" />
        <CardBody>
          <DescriptionList items={[
            { label: "Email", value: p.email },
            { label: "Account type", value: p.role === "admin" ? "OceanX administrator" : "Customer" },
            { label: "Member since", value: formatDate(p.created_at.slice(0, 10)) },
            { label: "Account ID", value: <span className="font-mono text-xs">{p.id}</span> },
          ]} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Email address" />
        <CardBody><EmailForm email={p.email} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Close account" />
        <CardBody>
          <p className="text-sm text-navy-600">To close your account and permanently delete your data, contact OceanX support from your registered email address. We keep your records until you ask us to delete them.</p>
        </CardBody>
      </Card>
    </>
  );
}
