"use client";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { TIMEZONES } from "@/lib/constants";
import type { ActionState, Property } from "@/lib/types";

export function PropertyForm({
  property,
  action,
  cancelHref,
}: {
  property?: Property;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  cancelHref: string;
}) {
  const tzs = property && !TIMEZONES.includes(property.timezone) ? [property.timezone, ...TIMEZONES] : TIMEZONES;
  return (
    <ActionForm action={action}>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="name" label="Property name" required className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={property?.name} placeholder="e.g. Coral Breeze Guesthouse" required />
        </FormField>
        <FormField name="address" label="Address" className="sm:col-span-2">
          <Input id="address" name="address" defaultValue={property?.address ?? ""} placeholder="Street, island / city" />
        </FormField>
        <FormField name="contact_number" label="Contact number">
          <Input id="contact_number" name="contact_number" type="tel" defaultValue={property?.contact_number ?? ""} placeholder="+960 …" />
        </FormField>
        <FormField name="timezone" label="Timezone" required hint="All dates and times for this property use this timezone.">
          <Select id="timezone" name="timezone" defaultValue={property?.timezone ?? "Indian/Maldives"}>
            {tzs.map((t) => (
              <option key={t} value={t}>{t.replace("_", " ")}</option>
            ))}
          </Select>
        </FormField>
        <FormField name="checkin_time" label="Standard check-in time">
          <Input id="checkin_time" name="checkin_time" type="time" defaultValue={property?.checkin_time?.slice(0, 5) ?? "14:00"} />
        </FormField>
        <FormField name="checkout_time" label="Standard check-out time">
          <Input id="checkout_time" name="checkout_time" type="time" defaultValue={property?.checkout_time?.slice(0, 5) ?? "12:00"} />
        </FormField>
        <FormField name="description" label="Description" className="sm:col-span-2">
          <Textarea id="description" name="description" defaultValue={property?.description ?? ""} rows={3} />
        </FormField>
        <FormField name="notes" label="Internal notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={property?.notes ?? ""} rows={3} placeholder="Wi-Fi details, key locations, supplier contacts…" />
        </FormField>
        <div className="sm:col-span-2">
          <Checkbox
            name="auto_create_cleaning_task"
            defaultChecked={property?.auto_create_cleaning_task ?? true}
            label="Create a cleaning task automatically when a guest checks out"
            description="You can still choose per check-out. The room always needs cleaning before it becomes available."
          />
        </div>
      </div>
      <FormActions>
        <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>
        <SubmitButton>{property ? "Save changes" : "Create property"}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
