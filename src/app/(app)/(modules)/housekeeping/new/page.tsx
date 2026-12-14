import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { TaskForm } from "@/components/housekeeping/task-form";
import { saveTask } from "@/lib/actions/housekeeping";
import { getFormOptions, getTeam } from "@/lib/queries";

export const metadata: Metadata = { title: "New cleaning task" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [opts, team] = await Promise.all([getFormOptions(), getTeam()]);
  if (!opts.rooms.length) redirect("/rooms/new");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New cleaning task" back={<BackLink href="/housekeeping">Housekeeping</BackLink>} />
      <Card><CardBody>
        <TaskForm rooms={opts.rooms} properties={opts.properties} stays={opts.stays} team={team}
          defaults={{ room_id: sp.room, scheduled_date: sp.date, stay_id: sp.stay, task_type: sp.type }}
          action={saveTask.bind(null, null)} cancelHref="/housekeeping" />
      </CardBody></Card>
    </div>
  );
}
