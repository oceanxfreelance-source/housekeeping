"use client";
import * as React from "react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { TASK_TYPE } from "@/lib/constants";
import type { ActionState, HousekeepingTask } from "@/lib/types";

type RoomOpt = { id: string; room_number: string; name: string | null; property_id: string };
type PropOpt = { id: string; name: string; today: string };
type StayOpt = { id: string; room_id: string; label: string };
type MemberOpt = { user_id: string; display_name: string; role: string; active: boolean };

export function TaskForm({
  task,
  rooms,
  properties,
  stays,
  team = [],
  defaults,
  action,
  cancelHref,
}: {
  task?: HousekeepingTask;
  rooms: RoomOpt[];
  properties: PropOpt[];
  stays: StayOpt[];
  team?: MemberOpt[];
  defaults?: { room_id?: string; scheduled_date?: string; stay_id?: string; task_type?: string };
  action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  cancelHref: string;
}) {
  const initialRoom = rooms.find((r) => r.id === (task?.room_id ?? defaults?.room_id));
  const [propertyId, setPropertyId] = React.useState(initialRoom?.property_id ?? properties[0]?.id ?? "");
  const [roomId, setRoomId] = React.useState(initialRoom?.id ?? "");
  const today = properties.find((p) => p.id === propertyId)?.today ?? new Date().toISOString().slice(0, 10);
  const roomStays = stays.filter((s) => s.room_id === roomId);
  const [memberId, setMemberId] = React.useState(task?.assigned_user_id ?? "");
  const activeTeam = team.filter((m) => m.active || m.user_id === memberId);
  const locked = task && task.status !== "pending" && task.status !== "cancelled";

  return (
    <ActionForm action={action}>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField name="property" label="Property">
          <Select id="property" value={propertyId} disabled={!!locked} onChange={(e) => { setPropertyId(e.target.value); setRoomId(""); }}>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </FormField>
        <FormField name="room_id" label="Room" required>
          {locked && <input type="hidden" name="room_id" value={roomId} />}
          <Select id="room_id" name={locked ? undefined : "room_id"} value={roomId} disabled={!!locked} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">Select a room…</option>
            {rooms.filter((r) => r.property_id === propertyId).map((r) => <option key={r.id} value={r.id}>{r.room_number}{r.name ? ` · ${r.name}` : ""}</option>)}
          </Select>
        </FormField>
        <FormField name="task_type" label="Cleaning type">
          <Select id="task_type" name="task_type" defaultValue={task?.task_type ?? defaults?.task_type ?? "checkout"}>
            {Object.entries(TASK_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </FormField>
        <FormField name="scheduled_date" label="Cleaning date" required>
          {locked && <input type="hidden" name="scheduled_date" value={task.scheduled_date} />}
          <Input id="scheduled_date" name={locked ? undefined : "scheduled_date"} type="date" disabled={!!locked} defaultValue={task?.scheduled_date ?? defaults?.scheduled_date ?? today} />
        </FormField>
        {activeTeam.length > 0 ? (
          <FormField name="assigned_user_id" label="Assign to" hint={memberId ? "Shows in their staff app" : "Unassigned tasks are visible to all staff"}>
            <Select id="assigned_user_id" name="assigned_user_id" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Anyone on the team</option>
              {activeTeam.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}{m.active ? "" : " (paused)"}</option>)}
            </Select>
          </FormField>
        ) : (
          <FormField name="assigned_to" label="Assigned person" hint="Optional. Add staff accounts in Settings → Team.">
            <Input id="assigned_to" name="assigned_to" defaultValue={task?.assigned_to ?? ""} placeholder="Housekeeper name" />
          </FormField>
        )}
        <FormField name="priority" label="Priority">
          <Select id="priority" name="priority" defaultValue={task?.priority ?? "normal"}>
            <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
          </Select>
        </FormField>
        <FormField name="stay_id" label="Related guest stay" hint="Optional" className="sm:col-span-2">
          <Select id="stay_id" name="stay_id" defaultValue={task?.stay_id ?? defaults?.stay_id ?? ""} key={roomId}>
            <option value="">No related guest</option>
            {roomStays.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </FormField>
        <FormField name="notes" label="Cleaning notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" rows={3} defaultValue={task?.notes ?? ""} placeholder="Special instructions" />
        </FormField>
      </div>
      <FormActions>
        <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>
        <SubmitButton>{task ? "Save changes" : "Create task"}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
