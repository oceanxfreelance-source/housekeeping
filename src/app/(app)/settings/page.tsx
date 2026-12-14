import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ProfileForm } from "@/components/settings/forms";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfileSettings() {
  const profile = await requireProfile();
  return (
    <Card>
      <CardHeader title="Personal profile" description="Your name and contact details" />
      <CardBody><ProfileForm profile={profile} /></CardBody>
    </Card>
  );
}
