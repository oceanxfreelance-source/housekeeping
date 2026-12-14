import type { Metadata } from "next";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PasswordForm, SignOutEverywhere } from "@/components/settings/forms";

export const metadata: Metadata = { title: "Security" };

export default function SecuritySettings() {
  return (
    <>
      <Card>
        <CardHeader title="Change password" />
        <CardBody><PasswordForm /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Sessions" description="If you used OceanX Housekeeping on a shared or lost device, sign out everywhere." />
        <CardBody><SignOutEverywhere /></CardBody>
      </Card>
      <Card>
        <CardHeader title="How your data is protected" />
        <CardBody>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-navy-600">
            <li>Every record is tied to your account and isolated by database-level row security.</li>
            <li>Passwords are handled by Supabase Auth and never stored by OceanX.</li>
            <li>Payment receipts are stored privately and are only visible to you and OceanX administrators.</li>
          </ul>
        </CardBody>
      </Card>
    </>
  );
}
