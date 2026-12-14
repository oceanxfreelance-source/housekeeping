"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { DialogButton, useCloseDialog } from "@/components/ui/dialog-button";
import { Select, Textarea } from "@/components/ui/input";
import { assignRequest, createRequest } from "@/lib/actions/requests";
import { REQUEST_CATEGORY } from "@/lib/constants";

type Member = { user_id: string; display_name: string; active: boolean };

export function AssignSelect({ requestId, value, team, disabled }: { requestId: string; value: string | null; team: Member[]; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const options = team.filter((m) => m.active || m.user_id === value);
  if (!options.length) return null;
  return (
    <Select
      aria-label="Assign to"
      className="h-8 w-auto min-w-36 text-xs"
      value={value ?? ""}
      disabled={pending || disabled}
      onChange={(e) =>
        start(async () => {
          const res = await assignRequest(requestId, e.target.value || null);
          if (res.ok) {
            toast.success(res.message ?? "Saved");
            router.refresh();
          } else toast.error(res.error ?? "Could not assign");
        })
      }
    >
      <option value="">Unassigned</option>
      {options.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
    </Select>
  );
}

function NewRequestForm({ rooms, team, defaultRoom }: { rooms: { id: string; label: string }[]; team: Member[]; defaultRoom?: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={createRequest} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="room_id" label="Room" required>
          <Select id="room_id" name="room_id" defaultValue={defaultRoom ?? ""}>
            <option value="">Select a room…</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </Select>
        </FormField>
        <FormField name="category" label="Request">
          <Select id="category" name="category" defaultValue="towels">
            {Object.entries(REQUEST_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </FormField>
        <FormField name="priority" label="Priority">
          <Select id="priority" name="priority" defaultValue="normal">
            <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
          </Select>
        </FormField>
        <FormField name="assigned_user_id" label="Assign to">
          <Select id="assigned_user_id" name="assigned_user_id" defaultValue="">
            <option value="">Anyone on the team</option>
            {team.filter((m) => m.active).map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
          </Select>
        </FormField>
        <FormField name="details" label="Details" className="sm:col-span-2">
          <Textarea id="details" name="details" rows={3} maxLength={500} placeholder="e.g. Guest called reception asking for 2 extra pillows" />
        </FormField>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent">Create request</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function NewRequestButton(props: { rooms: { id: string; label: string }[]; team: Member[]; defaultRoom?: string; variant?: "accent" | "secondary"; small?: boolean }) {
  return (
    <DialogButton title="New service request" description="Log a request that came by phone or at reception" label={<><Plus />New request</>} variant={props.variant ?? "accent"} buttonSize={props.small ? "sm" : undefined}>
      <NewRequestForm {...props} />
    </DialogButton>
  );
}
