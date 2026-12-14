"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { saveMaintenance } from "@/lib/actions/maintenance";
import type { MaintenanceRecord } from "@/lib/types";

export function MaintenanceForm({
  rooms,
  roomId,
  record,
}: {
  rooms: { id: string; label: string }[];
  roomId?: string;
  record?: MaintenanceRecord;
}) {
  const close = useCloseDialog();
  return (
    <ActionForm action={saveMaintenance.bind(null, record?.id ?? null)} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        {roomId && !record ? (
          <input type="hidden" name="room_id" value={roomId} />
        ) : (
          <FormField name="room_id" label="Room" className="sm:col-span-2">
            <Select id="room_id" name="room_id" defaultValue={record?.room_id ?? roomId}>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </Select>
          </FormField>
        )}
        <FormField name="title" label="Issue" required className="sm:col-span-2">
          <Input id="title" name="title" defaultValue={record?.title} placeholder="e.g. AC leaking water" />
        </FormField>
        <FormField name="priority" label="Priority">
          <Select id="priority" name="priority" defaultValue={record?.priority ?? "normal"}>
            <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
          </Select>
        </FormField>
        <FormField name="status" label="Status">
          <Select id="status" name="status" defaultValue={record?.status ?? "open"}>
            <option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
          </Select>
        </FormField>
        <FormField name="description" label="Details" className="sm:col-span-2">
          <Textarea id="description" name="description" defaultValue={record?.description ?? ""} rows={3} />
        </FormField>
        <FormField name="resolution_notes" label="Resolution notes" className="sm:col-span-2">
          <Textarea id="resolution_notes" name="resolution_notes" defaultValue={record?.resolution_notes ?? ""} rows={2} />
        </FormField>
        {!record && (
          <div className="sm:col-span-2">
            <Checkbox name="take_out_of_service" label="Take the room out of service" description="Blocks check-ins and cleaning until it is returned to service." />
          </div>
        )}
      </div>
      <FormActions><SubmitButton>{record ? "Save changes" : "Record issue"}</SubmitButton></FormActions>
    </ActionForm>
  );
}
