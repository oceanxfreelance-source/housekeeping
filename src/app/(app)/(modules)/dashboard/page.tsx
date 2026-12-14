import type { Metadata } from "next";
import { BedDouble, Building2, ClipboardList, Plus, Sparkles } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { loadSampleData, removeSampleData } from "@/lib/actions/sample";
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
  const hasSample = props.some((p) => p.notes?.startsWith("Sample data"));

  return (
    <>
      {hasSample && (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl bg-violet-50 p-4 ring-1 ring-violet-200 sm:flex-row sm:items-center">
          <Sparkles className="size-5 shrink-0 text-violet-600" />
          <p className="flex-1 text-sm text-violet-900">
            <b>You&apos;re exploring sample data</b> in &ldquo;Coral Guesthouse (Sample)&rdquo;. Try checking guests in and out, starting cleaning and opening reports. Remove it whenever you&apos;re ready to add your own property.
          </p>
          <ActionButton action={removeSampleData} size="sm" variant="secondary"
            confirm={{ title: "Remove sample data?", description: "The sample property, its rooms, stays, tasks and sample guests will be deleted. Your own data is not affected.", confirmLabel: "Remove sample data", danger: true }}>
            Remove sample data
          </ActionButton>
        </div>
      )}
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
      {step === 1 && (
        <Card className="mt-6 flex flex-col gap-4 bg-gradient-to-br from-violet-50 to-ocean-50 p-5 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white"><Sparkles className="size-5" /></div>
          <div className="flex-1">
            <p className="font-semibold text-navy-900">Just looking around?</p>
            <p className="text-sm text-navy-600">Load a sample guesthouse with 8 rooms, guests, stays and cleaning tasks. You can remove it with one click.</p>
          </div>
          <ActionButton action={loadSampleData} variant="primary">Explore with sample data</ActionButton>
        </Card>
      )}
    </div>
  );
}
