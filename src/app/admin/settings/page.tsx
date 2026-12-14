import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { AppSettingsForm } from "@/components/admin/admin-forms";
import type { AppSettings } from "@/lib/types";

export const metadata = { title: "Payment settings" };

export default async function AdminSettings() {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("*").single();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Plan & payment settings" description="One plan: OceanX Housekeeping. These details appear on every customer's subscription page." />
      <Card><CardBody><AppSettingsForm s={data as AppSettings} /></CardBody></Card>
    </div>
  );
}
