import type { Metadata } from "next";
import { BedDouble, Building2, ClipboardList, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectFilter } from "@/components/ui/filters";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getProfile, getProperties } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayIn } from "@/lib/format";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const sp = await searchParams;
  const [profile, props] = await Promise.all([getProfile(), getProperties()]);
  const propertyId = isUuid(sp.property) && props.some((p) => p.id === sp.property) ? sp.property : undefined;
  const tz = props.find((p) => p.id === propertyId)?.timezone ?? props[0]?.timezone ?? profile?.timezone ?? "Indian/Maldives";
  const first = profile?.full_name?.split(" ")[0];

  if (props.length === 0) return <Onboarding name={first} />;
  const supabase = await createClient();
  const { count: roomCount } = await supabase.from("rooms").select("id", { count: "exact", head: true });
  if (!roomCount) return <Onboarding name={first} step={2} propertyId={props[0].id} />;

  return (
    <>
      <PageHeader
        title={first ? `Good ${greeting(tz)}, ${first}` : "Dashboard"}
        description={formatDate(todayIn(tz), { weekday: "long" })}
        actions={
          <>
            {props.length > 1 && <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />}
            <ButtonLink href="/stays/new" variant="accent"><Plus /> New stay</ButtonLink>
          </>
        }
      />
      <DashboardView propertyId={propertyId} />
    </>
  );
}

function greeting(tz: string) {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function Onboarding({ name, step = 1, propertyId }: { name?: string; step?: number; propertyId?: string }) {
  const steps = [
    { n: 1, icon: Building2, title: "Add your property", text: "Name, address and timezone.", href: "/properties/new", cta: "Add property" },
    { n: 2, icon: BedDouble, title: "Add rooms", text: "Add rooms one by one or a whole range at once.", href: `/rooms/new${propertyId ? `?property=${propertyId}` : ""}`, cta: "Add rooms" },
    { n: 3, icon: ClipboardList, title: "Create your first stay", text: "Record a guest's arrival and departure.", href: "/stays/new", cta: "New stay" },
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Welcome${name ? `, ${name}` : ""} 👋`} description="Let's set up OceanX Housekeeping. It takes about two minutes." />
      <div className="space-y-3">
        {steps.map((s) => {
          const done = s.n < step;
          const current = s.n === step;
          return (
            <Card key={s.n} className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center ${current ? "ring-2 ring-ocean-400" : ""} ${done ? "opacity-60" : ""}`}>
              <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${current ? "bg-ocean-600 text-white" : "bg-navy-50 text-navy-500"}`}>
                <s.icon className="size-5" />
              </div>
              <div className="flex-1">
                <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">Step {s.n}{done ? " · done" : ""}</p>
                <p className="font-semibold text-navy-900">{s.title}</p>
                <p className="text-sm text-navy-500">{s.text}</p>
              </div>
              {current && <ButtonLink href={s.href} variant="accent">{s.cta}</ButtonLink>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
