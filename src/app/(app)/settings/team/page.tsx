import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Smartphone, Users } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTeam } from "@/lib/queries";
import { isoDaysAgo } from "@/lib/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/misc";
import { AddStaffButton, StaffRow } from "@/components/team/team-forms";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const profile = await requireProfile();
  if (profile.account_type !== "owner") redirect("/staff");
  const team = await getTeam();
  const supabase = await createClient();
  const admin = createAdminClient();
  const ids = team.map((m) => m.user_id);
  const since = isoDaysAgo(30);

  const [emailsRes, tasksRes, reqRes] = await Promise.all([
    // Staff emails live on their own profiles; read them server-side, only for this owner's team.
    admin && ids.length ? admin.from("profiles").select("id,email").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("housekeeping_tasks").select("assigned_user_id").eq("status", "completed").gte("completed_at", since).in("assigned_user_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("service_requests").select("assigned_user_id").eq("status", "completed").gte("completed_at", since).in("assigned_user_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const emails = new Map(((emailsRes.data ?? []) as { id: string; email: string }[]).map((p) => [p.id, p.email]));
  const count = (rows: { assigned_user_id: string | null }[] | null, id: string) => (rows ?? []).filter((r) => r.assigned_user_id === id).length;

  return (
    <>
      <Card>
        <CardHeader title="Team" description="Give housekeepers and technicians their own login" icon={<Users />} action={team.length ? <AddStaffButton /> : undefined} />
        {!admin && (
          <div className="p-5"><Alert tone="warning">Staff accounts need the server key SUPABASE_SERVICE_ROLE_KEY to be configured.</Alert></div>
        )}
        {team.length === 0 ? (
          <EmptyState icon={Users} title="No staff yet" description="Add your housekeepers so they can see their rooms, start and finish cleaning, and answer guest requests from their phone." action={<AddStaffButton />} />
        ) : (
          <ul className="divide-y divide-navy-50">
            {team.map((m) => (
              <StaffRow key={m.id} member={m} email={emails.get(m.user_id) ?? null}
                stats={{ tasks: count(tasksRes.data as { assigned_user_id: string | null }[], m.user_id), requests: count(reqRes.data as { assigned_user_id: string | null }[], m.user_id) }} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="How staff use OceanX" icon={<Smartphone />} />
        <CardBody>
          <ol className="grid gap-4 text-sm text-navy-600 sm:grid-cols-3">
            <li><span className="mb-1 block font-semibold text-navy-900">1. Sign in on their phone</span>Same website, with the email and password you set here. They can install it like an app.</li>
            <li><span className="mb-1 block font-semibold text-navy-900">2. See today&apos;s work</span>Rooms to clean, Do Not Disturb and Make Up Room signs, VIP arrivals and new guest requests.</li>
            <li><span className="mb-1 block font-semibold text-navy-900">3. Tap start and done</span>Cleaning times are recorded by the server and appear in your reports.</li>
          </ol>
        </CardBody>
      </Card>
    </>
  );
}
