import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { NotificationPrefsForm } from "@/components/settings/forms";

export const metadata: Metadata = { title: "Notification preferences" };

export default async function NotificationSettings() {
  const profile = await requireProfile();
  return (
    <Card>
      <CardHeader title="Notification preferences" description="Choose which in-app reminders you receive. We only notify you once per event." />
      <CardBody><NotificationPrefsForm profile={profile} /></CardBody>
    </Card>
  );
}
