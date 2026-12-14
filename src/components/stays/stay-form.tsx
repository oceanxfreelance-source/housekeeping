"use client";
import * as React from "react";
import { UserPlus } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { GuestFields } from "@/components/guests/guest-fields";
import { quickCreateGuest } from "@/lib/actions/guests";
import { addDays } from "@/lib/format";
import type { ActionState, Stay } from "@/lib/types";

type RoomOpt = { id: string; room_number: string; name: string | null; property_id: string; capacity: number; status: string };
type PropOpt = { id: string; name: string; today: string };
type GuestOpt = { id: string; full_name: string; phone: string };

export function StayForm({
  stay,
  rooms,
  properties,
  guests: initialGuests,
  defaults,
  action,
  cancelHref,
}: {
  stay?: Stay;
  rooms: RoomOpt[];
  properties: PropOpt[];
  guests: GuestOpt[];
  defaults?: { room_id?: string; guest_id?: string; arrival_date?: string };
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  cancelHref: string;
}) {
  const initialRoom = rooms.find((r) => r.id === (stay?.room_id ?? defaults?.room_id));
  const [propertyId, setPropertyId] = React.useState(initialRoom?.property_id ?? properties[0]?.id ?? "");
  const [roomId, setRoomId] = React.useState(initialRoom?.id ?? "");
  const [guests, setGuests] = React.useState(initialGuests);
  const [guestId, setGuestId] = React.useState(stay?.guest_id ?? defaults?.guest_id ?? "");
  const [guestFilter, setGuestFilter] = React.useState("");
  const [newGuestOpen, setNewGuestOpen] = React.useState(false);
  const today = properties.find((p) => p.id === propertyId)?.today ?? new Date().toISOString().slice(0, 10);
  const [arrival, setArrival] = React.useState(stay?.arrival_date ?? defaults?.arrival_date ?? today);
  const [departure, setDeparture] = React.useState(stay?.expected_checkout_date ?? addDays(defaults?.arrival_date ?? today, 1));
  const propRooms = rooms.filter((r) => r.property_id === propertyId);
  const room = rooms.find((r) => r.id === roomId);
  const locked = stay && stay.status !== "reserved";
  const filteredGuests = guestFilter
    ? guests.filter((g) => `${g.full_name} ${g.phone}`.toLowerCase().includes(guestFilter.toLowerCase()) || g.id === guestId)
    : guests;

  return (
    <>
      <ActionForm action={action}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField name="guest_id" label="Guest" required>
              <div className="flex flex-col gap-2 sm:flex-row">
                {guests.length > 8 && (
                  <Input placeholder="Filter guests…" value={guestFilter} onChange={(e) => setGuestFilter(e.target.value)} className="sm:w-48" aria-label="Filter guests" />
                )}
                <Select id="guest_id" name="guest_id" value={guestId} onChange={(e) => setGuestId(e.target.value)} className="flex-1">
                  <option value="">Select a guest…</option>
                  {filteredGuests.map((g) => <option key={g.id} value={g.id}>{g.full_name} · {g.phone}</option>)}
                </Select>
                <Button variant="secondary" onClick={() => setNewGuestOpen(true)}><UserPlus /> New guest</Button>
              </div>
            </FormField>
          </div>
          <FormField name="property" label="Property">
            <Select id="property" value={propertyId} disabled={!!locked} onChange={(e) => { setPropertyId(e.target.value); setRoomId(""); }}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </FormField>
          <FormField name="room_id" label="Room" required hint={room ? `Sleeps ${room.capacity}` : undefined}>
            {locked && <input type="hidden" name="room_id" value={roomId} />}
            <Select id="room_id" name={locked ? undefined : "room_id"} value={roomId} disabled={!!locked} onChange={(e) => setRoomId(e.target.value)}>
              <option value="">Select a room…</option>
              {propRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_number}{r.name ? ` · ${r.name}` : ""}{r.status === "maintenance" ? " (maintenance)" : ""}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField name="arrival_date" label="Arrival date" required>
            {locked && <input type="hidden" name="arrival_date" value={arrival} />}
            <Input id="arrival_date" name={locked ? undefined : "arrival_date"} type="date" value={arrival} disabled={!!locked}
              onChange={(e) => {
                setArrival(e.target.value);
                if (e.target.value && departure <= e.target.value) setDeparture(addDays(e.target.value, 1));
              }} />
          </FormField>
          <FormField name="expected_checkout_date" label="Expected check-out date" required hint={arrival && departure > arrival ? `${Math.round((Date.parse(departure) - Date.parse(arrival)) / 86400000)} night(s)` : undefined}>
            <Input id="expected_checkout_date" name="expected_checkout_date" type="date" min={arrival ? addDays(arrival, 1) : undefined} value={departure} onChange={(e) => setDeparture(e.target.value)} />
          </FormField>
          <FormField name="number_of_guests" label="Number of guests" required>
            <Input id="number_of_guests" name="number_of_guests" type="number" min={1} max={room?.capacity ?? 50} defaultValue={stay?.number_of_guests ?? 1} />
          </FormField>
          <FormField name="notes" label="Stay notes" className="sm:col-span-2">
            <Textarea id="notes" name="notes" rows={2} defaultValue={stay?.notes ?? ""} placeholder="Arrival flight, transfer, special requests…" />
          </FormField>
          {!stay && arrival === today && (
            <div className="sm:col-span-2">
              <Checkbox name="check_in_now" label="Check the guest in now" description="Records the actual check-in time immediately. The room must be clean." />
            </div>
          )}
        </div>
        <FormActions>
          <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>
          <SubmitButton>{stay ? "Save changes" : "Create stay"}</SubmitButton>
        </FormActions>
      </ActionForm>

      <Dialog open={newGuestOpen} onClose={() => setNewGuestOpen(false)} title="New guest">
        <ActionForm
          action={quickCreateGuest}
          onSuccess={(s) => {
            const g = s.data as GuestOpt;
            setGuests((prev) => [g, ...prev]);
            setGuestId(g.id);
            setGuestFilter("");
            setNewGuestOpen(false);
          }}
        >
          <GuestFields compact />
          <FormActions>
            <Button variant="secondary" onClick={() => setNewGuestOpen(false)}>Cancel</Button>
            <SubmitButton>Add guest</SubmitButton>
          </FormActions>
        </ActionForm>
      </Dialog>
    </>
  );
}
