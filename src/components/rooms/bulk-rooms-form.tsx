"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input, Select } from "@/components/ui/input";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { bulkCreateRooms } from "@/lib/actions/rooms";
import { ROOM_TYPES } from "@/lib/constants";

export function BulkRoomsForm({ properties, defaultPropertyId }: { properties: { id: string; name: string }[]; defaultPropertyId?: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={bulkCreateRooms} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="property_id" label="Property" className="sm:col-span-2">
          <Select id="property_id" name="property_id" defaultValue={defaultPropertyId ?? properties[0]?.id}>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </FormField>
        <FormField name="from" label="From number"><Input id="from" name="from" type="number" defaultValue={101} /></FormField>
        <FormField name="to" label="To number"><Input id="to" name="to" type="number" defaultValue={110} /></FormField>
        <FormField name="prefix" label="Prefix" hint="Optional, e.g. A-"><Input id="prefix" name="prefix" /></FormField>
        <FormField name="capacity" label="Capacity"><Input id="capacity" name="capacity" type="number" defaultValue={2} /></FormField>
        <FormField name="room_type" label="Room type" className="sm:col-span-2">
          <Select id="room_type" name="room_type">{ROOM_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
        </FormField>
      </div>
      <FormActions><SubmitButton>Create rooms</SubmitButton></FormActions>
    </ActionForm>
  );
}
