import { Card, CardHeader } from "@/components/ui/card";
import { SummaryCards } from "./summary-cards";
import { StatusChart } from "./status-chart";
import { ArrivalsPanel, CleaningOverview, CleaningPanel, CompletedPanel, DeparturesPanel, UpcomingPanel } from "./activity-panels";
import { getDayActivity } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import type { DashboardSummary } from "@/lib/types";

/** Full operational dashboard; scoped to one property when propertyId is given. */
export async function DashboardView({ propertyId }: { propertyId?: string }) {
  const supabase = await createClient();
  const [{ data }, activity, props] = await Promise.all([
    supabase.rpc("dashboard_summary", { p_property_id: propertyId ?? null }),
    getDayActivity(propertyId),
    getProperties(),
  ]);
  const s = data as DashboardSummary;
  const multi = !propertyId && props.length > 1;
  return (
    <div className="space-y-6">
      <SummaryCards s={s} propertyId={propertyId} showProperties={!propertyId} />
      <div className="grid gap-6 lg:grid-cols-3">
        <CleaningOverview pending={s.tasks_pending} inProgress={s.cleaning_in_progress} completed={s.cleaning_completed_today} overdue={s.tasks_overdue} />
        <Card className="lg:col-span-2">
          <CardHeader title="Room status" description="Live status of every room" />
          <div className="p-5"><StatusChart breakdown={s.status_breakdown} /></div>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ArrivalsPanel a={activity} multi={multi} />
        <DeparturesPanel a={activity} multi={multi} props={props} />
        <CleaningPanel a={activity} multi={multi} />
        <CompletedPanel a={activity} />
      </div>
      <UpcomingPanel a={activity} multi={multi} />
    </div>
  );
}
