"use client";
import * as React from "react";
import { Ship, Trash2 } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { addBoatPass, addLeave, clearShift, decideRequest, saveMemberSchedule, saveShift } from "@/lib/actions/team-ops";
import { LEAVE_TYPE, LEAVE_TYPES, SHIFT, SHIFTS, WEEKDAYS_LONG, hhmm, shiftHours, weekday } from "@/lib/team";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActionState, BoatPass, LeaveRequest, RosterShift, TeamMember } from "@/lib/types";

type Member = Pick<TeamMember, "id" | "display_name" | "role"> & { off_days: number[] };

// ---------------------------------------------------------------------------
// Shared fields (owner and staff forms)
// ---------------------------------------------------------------------------
function MemberSelect({ members, value }: { members: Pick<TeamMember, "id" | "display_name">[]; value?: string }) {
  return (
    <FormField name="member_id" label="Team member" required>
      <Select id="member_id" name="member_id" defaultValue={value ?? ""}>
        <option value="" disabled>Choose…</option>
        {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
      </Select>
    </FormField>
  );
}

export function LeaveFields({ today }: { today: string }) {
  return (
    <>
      <FormField name="leave_type" label="Type of leave" required>
        <Select id="leave_type" name="leave_type" defaultValue="annual">
          {LEAVE_TYPES.map((t) => <option key={t} value={t}>{LEAVE_TYPE[t].label}</option>)}
        </Select>
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField name="start_date" label="First day" required><Input id="start_date" name="start_date" type="date" defaultValue={today} /></FormField>
        <FormField name="end_date" label="Last day" required><Input id="end_date" name="end_date" type="date" defaultValue={today} /></FormField>
      </div>
      <FormField name="reason" label="Reason" hint="Optional"><Textarea id="reason" name="reason" rows={2} maxLength={500} /></FormField>
    </>
  );
}

export function BoatFields({ today }: { today: string }) {
  return (
    <>
      <FormField name="destination" label="Going to" required><Input id="destination" name="destination" placeholder="e.g. Malé" maxLength={120} /></FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField name="travel_date" label="Travel date" required><Input id="travel_date" name="travel_date" type="date" defaultValue={today} min={today} /></FormField>
        <FormField name="depart_time" label="Boat out"><Input id="depart_time" name="depart_time" type="time" /></FormField>
        <FormField name="return_date" label="Return date" hint="Leave empty if same day"><Input id="return_date" name="return_date" type="date" min={today} /></FormField>
        <FormField name="return_time" label="Boat back"><Input id="return_time" name="return_time" type="time" /></FormField>
      </div>
      <FormField name="reason" label="Reason" hint="Optional"><Textarea id="reason" name="reason" rows={2} maxLength={500} /></FormField>
    </>
  );
}

function FormShell({ action, submit, children }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; submit: React.ReactNode; children: React.ReactNode }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={action} onSuccess={close}>
      <div className="space-y-4">{children}</div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent">{submit}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
// Owner forms
// ---------------------------------------------------------------------------
export function OwnerLeaveForm({ members, today }: { members: Member[]; today: string }) {
  return (
    <FormShell action={addLeave} submit="Add approved leave">
      <MemberSelect members={members} />
      <LeaveFields today={today} />
    </FormShell>
  );
}

export function OwnerBoatForm({ members, today }: { members: Member[]; today: string }) {
  return (
    <FormShell action={addBoatPass} submit={<><Ship />Issue boat pass</>}>
      <MemberSelect members={members} />
      <BoatFields today={today} />
    </FormShell>
  );
}

export function RejectForm({ kind, id }: { kind: "leave" | "boat"; id: string }) {
  return (
    <FormShell action={decideRequest.bind(null, kind, id, false)} submit="Reject">
      <FormField name="note" label="Reason for rejecting" hint="Optional — the staff member sees this">
        <Textarea id="note" name="note" rows={2} maxLength={500} placeholder={kind === "boat" ? "e.g. Boat is full, try the 2 pm boat" : "e.g. Peak occupancy that week"} />
      </FormField>
    </FormShell>
  );
}

export function ScheduleForm({ member }: { member: TeamMember }) {
  const off = new Set(member.off_days ?? []);
  return (
    <FormShell action={saveMemberSchedule.bind(null, member.id)} submit="Save">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-navy-800">Weekly off days</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WEEKDAYS_LONG.map((d, i) => (
            <label key={d} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-navy-200 has-[:checked]:bg-navy-900 has-[:checked]:text-white has-[:checked]:ring-navy-900">
              <input type="checkbox" name="off_days" value={i} defaultChecked={off.has(i)} className="sr-only" />{d}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-navy-500">Off days show on the roster automatically when no shift is planned that day.</p>
      </fieldset>
      <FormField name="annual_leave_days" label="Annual leave allowance (days per year)">
        <Input id="annual_leave_days" name="annual_leave_days" type="number" min={0} max={366} defaultValue={member.annual_leave_days ?? 30} />
      </FormField>
    </FormShell>
  );
}

// ---------------------------------------------------------------------------
// Roster grid: one dialog shared by every cell
// ---------------------------------------------------------------------------
type Cell = { member: Member; date: string; shift?: RosterShift };

export function RosterGrid({
  members, days, today, shifts, leave, boats,
}: {
  members: Member[];
  days: string[];
  today: string;
  shifts: RosterShift[];
  leave: LeaveRequest[];
  boats: BoatPass[];
}) {
  const [cell, setCell] = React.useState<Cell | null>(null);
  const byKey = new Map(shifts.map((s) => [`${s.member_id}|${s.shift_date}`, s]));
  const leaveOn = (m: string, d: string) => leave.find((l) => l.member_id === m && l.start_date <= d && l.end_date >= d);
  const boatOn = (m: string, d: string) => boats.find((b) => b.member_id === m && b.travel_date <= d && (b.return_date ?? b.travel_date) >= d);

  return (
    <>
      <div className="overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-navy-100 scrollbar-thin">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-navy-100 text-left text-xs text-navy-500">
              <th className="sticky left-0 z-10 w-40 bg-white px-4 py-3 font-medium">Team member</th>
              {days.map((d) => (
                <th key={d} className={cn("px-2 py-3 text-center font-medium", d === today && "text-ocean-700")}>
                  <div>{formatDate(d, { weekday: "short", day: undefined, month: undefined, year: undefined })}</div>
                  <div className={cn("text-base font-semibold text-navy-900", d === today && "text-ocean-700")}>{formatDate(d, { day: "numeric", month: undefined, year: undefined })}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-b border-navy-50 last:border-0">
                <td className="sticky left-0 z-10 bg-white px-4 py-2">
                  <p className="truncate font-medium text-navy-900">{m.display_name}</p>
                  <p className="text-xs text-navy-400 capitalize">{m.role}</p>
                </td>
                {days.map((d) => {
                  const s = byKey.get(`${m.id}|${d}`);
                  const lv = leaveOn(m.id, d);
                  const bt = boatOn(m.id, d);
                  const weeklyOff = !s && m.off_days.includes(weekday(d));
                  return (
                    <td key={d} className={cn("p-1 align-top", d === today && "bg-ocean-50/40")}>
                      <button type="button" onClick={() => setCell({ member: m, date: d, shift: s })}
                        className="flex min-h-14 w-full flex-col items-stretch gap-1 rounded-lg p-1 text-left transition hover:bg-navy-50 focus-visible:ring-2 focus-visible:ring-ocean-400 focus-visible:outline-none">
                        {lv ? (
                          <span className="rounded-md bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">{LEAVE_TYPE[lv.leave_type].label}</span>
                        ) : s ? (
                          <span className={cn("rounded-md px-2 py-1 text-xs ring-1", SHIFT[s.shift].cls)}>
                            <span className="block font-semibold">{SHIFT[s.shift].label}</span>
                            {s.shift !== "off" && <span className="block opacity-80">{shiftHours(s)}</span>}
                            {s.area && <span className="block truncate opacity-80">{s.area}</span>}
                          </span>
                        ) : weeklyOff ? (
                          <span className="rounded-md bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">Off (weekly)</span>
                        ) : (
                          <span className="py-1 text-center text-xs text-navy-300">+</span>
                        )}
                        {bt && <span className="flex items-center gap-1 rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-800 ring-1 ring-cyan-200"><Ship className="size-3" />{bt.destination}</span>}
                        {lv && s && s.shift !== "off" && <span className="text-[11px] font-medium text-rose-600">⚠ Shift planned during leave</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={!!cell} onClose={() => setCell(null)} size="sm"
        title={cell ? `${cell.member.display_name} · ${formatDate(cell.date, { weekday: "long", day: "numeric", month: "short", year: undefined })}` : ""}
        description={cell && leaveOn(cell.member.id, cell.date) ? "On approved leave this day." : undefined}>
        {cell && <ShiftForm key={`${cell.member.id}|${cell.date}`} cell={cell} onDone={() => setCell(null)} />}
      </Dialog>
    </>
  );
}

function ShiftForm({ cell, onDone }: { cell: Cell; onDone: () => void }) {
  const [shift, setShift] = React.useState(cell.shift?.shift ?? "morning");
  return (
    <ActionForm action={saveShift} onSuccess={onDone}>
      <input type="hidden" name="member_id" value={cell.member.id} />
      <input type="hidden" name="shift_date" value={cell.date} />
      <input type="hidden" name="shift" value={shift} />
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {SHIFTS.map((s) => (
            <button key={s} type="button" onClick={() => setShift(s)}
              className={cn("rounded-lg px-2 py-2 text-xs ring-1", shift === s ? "bg-navy-900 text-white ring-navy-900" : SHIFT[s].cls)}>
              <span className="block font-semibold">{SHIFT[s].label}</span>
              <span className="block opacity-75">{SHIFT[s].hours}</span>
            </button>
          ))}
        </div>
        {shift !== "off" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <FormField name="start_time" label="Start" hint="Optional"><Input id="start_time" name="start_time" type="time" defaultValue={hhmm(cell.shift?.start_time)} /></FormField>
              <FormField name="end_time" label="End" hint="Optional"><Input id="end_time" name="end_time" type="time" defaultValue={hhmm(cell.shift?.end_time)} /></FormField>
            </div>
            <FormField name="area" label="Villas / section" hint="Optional, e.g. Villas 101–110 or Beach villas">
              <Input id="area" name="area" maxLength={120} defaultValue={cell.shift?.area ?? ""} />
            </FormField>
          </>
        )}
        <FormField name="notes" label="Notes" hint="Optional"><Input id="notes" name="notes" maxLength={300} defaultValue={cell.shift?.notes ?? ""} /></FormField>
      </div>
      <FormActions>
        {cell.shift && (
          <ActionButton variant="ghost" className="mr-auto text-rose-700" action={async () => { const r = await clearShift(cell.member.id, cell.date); if (r.ok) onDone(); return r; }}>
            <Trash2 />Remove
          </ActionButton>
        )}
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <SubmitButton>Save shift</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
