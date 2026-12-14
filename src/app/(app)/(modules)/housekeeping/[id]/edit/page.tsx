import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { TaskForm } from "@/components/housekeeping/task-form";
import { saveTask } from "@/lib/actions/housekeeping";
import { getFormOptions, getTeam } from "@/lib/queries";
import { isUuid } from "@/lib/utils";
import type { HousekeepingTask } from "@/lib/types";

export const metadata: Metadata = { title: "Edit cleaning task" };

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data }, opts] = await Promise.all([supabase.from("housekeeping_tasks").select("*").eq("id", id).maybeSingle(), getFormOptions()]);
  const team = await getTeam();
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Edit cleaning task" back={<BackLink href={`/housekeeping/${id}`}>Task</BackLink>} />
      <Card><CardBody>
        <TaskForm task={data as HousekeepingTask} rooms={opts.rooms} properties={opts.properties} stays={opts.stays} team={team} action={saveTask.bind(null, id)} cancelHref={`/housekeeping/${id}`} />
      </CardBody></Card>
    </div>
  );
}
