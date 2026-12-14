"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input, Select } from "@/components/ui/input";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { overrideRoomStatus } from "@/lib/actions/rooms";

export function OverrideForm({ roomId, current }: { roomId: string; current: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={overrideRoomStatus.bind(null, roomId)} onSuccess={close}>
      <p className="mb-4 text-sm text-navy-600">
        Normally the room status follows check-outs and cleaning tasks. Use an override only when you have verified the room yourself.
        The change and your reason are recorded in the room history.
      </p>
      <div className="space-y-4">
        <FormField name="status" label="Set housekeeping status to">
          <Select id="status" name="status" defaultValue={current === "dirty" ? "clean" : "dirty"}>
            <option value="clean">Clean — available for guests</option>
            <option value="cleaned">Cleaned today</option>
            <option value="dirty">Requires cleaning</option>
          </Select>
        </FormField>
        <FormField name="reason" label="Reason" required>
          <Input id="reason" name="reason" placeholder="e.g. Inspected personally, room unused" />
        </FormField>
      </div>
      <FormActions><SubmitButton>Apply override</SubmitButton></FormActions>
    </ActionForm>
  );
}
