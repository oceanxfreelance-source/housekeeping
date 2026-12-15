"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { ROOM_DESIGNATION, ROOM_TYPES } from "@/lib/constants";
import type { ActionState, Property, Room } from "@/lib/types";

export function RoomForm({
  room,
  properties,
  defaultPropertyId,
  action,
  cancelHref,
}: {
  room?: Room;
  properties: Pick<Property, "id" | "name">[];
  defaultPropertyId?: string;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  cancelHref: string;
}) {
  const types = room && !ROOM_TYPES.includes(room.room_type) ? [room.room_type, ...ROOM_TYPES] : ROOM_TYPES;
  return (
    <ActionForm action={action}>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="property_id" label="Property" required className="sm:col-span-2">
          <Select id="property_id" name="property_id" defaultValue={room?.property_id ?? defaultPropertyId ?? properties[0]?.id}>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="room_number" label="Room number" required>
          <Input id="room_number" name="room_number" defaultValue={room?.room_number} placeholder="101" required />
        </FormField>
        <FormField name="name" label="Room name" hint="Optional, e.g. Ocean View">
          <Input id="name" name="name" defaultValue={room?.name ?? ""} />
        </FormField>
        <FormField name="room_type" label="Room type">
          <Select id="room_type" name="room_type" defaultValue={room?.room_type ?? "Standard"}>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="capacity" label="Capacity (guests)" required>
          <Input id="capacity" name="capacity" type="number" min={1} max={50} defaultValue={room?.capacity ?? 2} />
        </FormField>
        <FormField name="designation" label="Villa designation" hint="Standby, Show, Audit or Shutdown villas are shown separately on the dashboard while empty" className="sm:col-span-2">
          <Select id="designation" name="designation" defaultValue={room?.designation ?? ""}>
            <option value="">None (normal room)</option>
            {Object.entries(ROOM_DESIGNATION).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="description" label="Description" className="sm:col-span-2">
          <Textarea id="description" name="description" defaultValue={room?.description ?? ""} rows={3} />
        </FormField>
        <FormField name="notes" label="Special notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={room?.notes ?? ""} rows={2} placeholder="Amenities, accessibility, cleaning instructions…" />
        </FormField>
        <FormField name="maintenance_notes" label="Maintenance notes" className="sm:col-span-2">
          <Textarea id="maintenance_notes" name="maintenance_notes" defaultValue={room?.maintenance_notes ?? ""} rows={2} />
        </FormField>
        <div className="sm:col-span-2">
          <Checkbox
            name="out_of_service"
            defaultChecked={room?.out_of_service ?? false}
            label="Out of order (OOO)"
            description="The room cannot be checked in to or cleaned until it is returned to service."
          />
        </div>
      </div>
      <FormActions>
        <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>
        <SubmitButton>{room ? "Save changes" : "Add room"}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
