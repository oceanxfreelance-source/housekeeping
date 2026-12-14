"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, LogIn, LogOut, Pencil, RotateCcw, UserX, XCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Alert, Spinner } from "@/components/ui/misc";
import { cancelStay, checkIn, checkOut, reinstateStay, updateDeparture } from "@/lib/actions/stays";
import { addDays } from "@/lib/format";
import type { StayStatus } from "@/lib/types";

type Props = {
  stay: { id: string; status: StayStatus; arrival_date: string; expected_checkout_date: string };
  today: string;
  autoCreateTask: boolean;
  size?: "sm" | "md";
  compact?: boolean;
};

export function CheckInButton({ stayId, size = "md", label = "Check in" }: { stayId: string; size?: "sm" | "md"; label?: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [blocked, setBlocked] = React.useState<string | null>(null);

  const run = (override: boolean) =>
    start(async () => {
      const res = await checkIn(stayId, override);
      if (res.ok) {
        setBlocked(null);
        toast.success(res.message);
        router.refresh();
      } else if (!override && res.error && /cleaned|out of service/i.test(res.error)) {
        setBlocked(res.error);
      } else {
        toast.error(res.error);
      }
    });

  return (
    <>
      <Button size={size} variant="accent" onClick={() => run(false)} disabled={pending}>
        {pending ? <Spinner /> : <LogIn />} {label}
      </Button>
      <Dialog open={!!blocked} onClose={() => setBlocked(null)} title="Room is not ready" size="sm">
        <Alert tone="warning">{blocked}</Alert>
        <p className="mt-3 text-sm text-navy-600">You can check the guest in anyway. This manual override will be recorded in the room history.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setBlocked(null)}>Cancel</Button>
          <Button variant="primary" onClick={() => run(true)} disabled={pending}>{pending && <Spinner />}Check in anyway</Button>
        </div>
      </Dialog>
    </>
  );
}

export function CheckOutButton({ stayId, autoCreateTask, size = "md" }: { stayId: string; autoCreateTask: boolean; size?: "sm" | "md" }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size={size} variant="primary" onClick={() => setOpen(true)}><LogOut /> Check out</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Check out guest" description="The actual check-out time is recorded now. The room will require cleaning before it becomes available.">
        <ActionForm action={checkOut.bind(null, stayId)} onSuccess={() => setOpen(false)}>
          <Checkbox name="create_task" defaultChecked={autoCreateTask} label="Create a cleaning task for today" description="Recommended. Assign it now or later." />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField name="assigned_to" label="Assign to"><Input id="assigned_to" name="assigned_to" placeholder="Housekeeper name (optional)" /></FormField>
            <FormField name="priority" label="Priority">
              <Select id="priority" name="priority" defaultValue="normal">
                <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
              </Select>
            </FormField>
            <FormField name="notes" label="Cleaning notes" className="sm:col-span-2"><Textarea id="notes" name="notes" rows={2} placeholder="e.g. Extra towels used, check minibar" /></FormField>
          </div>
          <FormActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <SubmitButton><LogOut /> Confirm check-out</SubmitButton>
          </FormActions>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function ChangeDepartureButton({ stayId, current, arrival, size = "md" }: { stayId: string; current: string; arrival: string; size?: "sm" | "md" }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size={size} variant="secondary" onClick={() => setOpen(true)}><CalendarClock /> Change departure</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Change expected check-out" description="Linked cleaning schedules move with the new date. The actual check-out is recorded separately when the guest leaves." size="sm">
        <ActionForm action={updateDeparture.bind(null, stayId)} onSuccess={() => setOpen(false)}>
          <FormField name="expected_checkout_date" label="New expected check-out date">
            <Input id="expected_checkout_date" name="expected_checkout_date" type="date" min={addDays(arrival, 1)} defaultValue={current} required />
          </FormField>
          <FormActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <SubmitButton>Update date</SubmitButton>
          </FormActions>
        </ActionForm>
      </Dialog>
    </>
  );
}

export function StayActions({ stay, today, autoCreateTask, size = "md", compact }: Props) {
  if (stay.status === "reserved") {
    const canCheckIn = stay.arrival_date <= today && stay.expected_checkout_date > today;
    return (
      <div className="flex flex-wrap gap-2">
        {canCheckIn && <CheckInButton stayId={stay.id} size={size} />}
        {!compact && <ButtonLink href={`/stays/${stay.id}/edit`} variant="secondary" size={size}><Pencil /> Edit</ButtonLink>}
        {!compact && (
          <ActionButton variant="ghost" size={size} action={cancelStay.bind(null, stay.id, false)}
            confirm={{ title: "Cancel this reservation?", description: "The reservation is kept in guest history as cancelled.", confirmLabel: "Cancel reservation", danger: true }}>
            <XCircle /> Cancel
          </ActionButton>
        )}
        {!compact && stay.arrival_date <= today && (
          <ActionButton variant="ghost" size={size} action={cancelStay.bind(null, stay.id, true)}
            confirm={{ title: "Mark as no-show?", description: "The guest did not arrive. The room is released for these dates.", confirmLabel: "Mark no-show" }}>
            <UserX /> No-show
          </ActionButton>
        )}
      </div>
    );
  }
  if (stay.status === "checked_in") {
    return (
      <div className="flex flex-wrap gap-2">
        <CheckOutButton stayId={stay.id} autoCreateTask={autoCreateTask} size={size} />
        {!compact && <ChangeDepartureButton stayId={stay.id} current={stay.expected_checkout_date} arrival={stay.arrival_date} size={size} />}
      </div>
    );
  }
  if ((stay.status === "cancelled" || stay.status === "no_show") && !compact) {
    return (
      <ActionButton variant="secondary" size={size} action={reinstateStay.bind(null, stay.id)}>
        <RotateCcw /> Reinstate reservation
      </ActionButton>
    );
  }
  return null;
}
