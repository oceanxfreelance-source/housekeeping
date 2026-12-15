"use client";
import { CalendarPlus, Ship, Undo2 } from "lucide-react";
import { ActionForm, FormActions, SubmitButton } from "@/components/ui/action-form";
import { ActionButton } from "@/components/ui/action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogButton, useCloseDialog } from "@/components/ui/dialog-button";
import { BoatFields, LeaveFields } from "@/components/team/team-forms-ops";
import { staffCancelRequest, staffRequestBoatPass, staffRequestLeave } from "@/lib/actions/staff";
import { LEAVE_TYPE, SHIFT, TEAM_REQUEST_STATUS, WEEKDAYS_LONG, hhmm, shiftHours, weekday } from "@/lib/team";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActionState, BoatPass, LeaveRequest, RosterShift } from "@/lib/types";

export type StaffTeam = {
  today: string;
  off_days: number[];
  annual_allowance: number;
  annual_used: number;
  roster: Omit<RosterShift, "id" | "member_id">[];
  leave: Omit<LeaveRequest, "member_id" | "requested_by" | "decided_at">[];
  boat_passes: Omit<BoatPass, "member_id" | "requested_by" | "decided_at">[];
};

function RequestForm({ action, children, submit }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; children: React.ReactNode; submit: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={action} onSuccess={close}>
      <div className="space-y-4">{children}</div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent" size="lg">{submit}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

const day = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short", year: undefined });

export function StaffTeamView({ data }: { data: StaffTeam }) {
  const { today } = data;
  const byDate = new Map(data.roster.map((r) => [r.shift_date, r]));
  const approvedLeave = data.leave.filter((l) => l.status === "approved");
  const next = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const passes = data.boat_passes;
  const activePass = passes.find((b) => b.status === "approved" && (b.return_date ?? b.travel_date) >= today);
  const left = data.annual_allowance - data.annual_used;

  function entry(d: string) {
    const lv = approvedLeave.find((l) => l.start_date <= d && l.end_date >= d);
    if (lv) return { label: LEAVE_TYPE[lv.leave_type].label, sub: "Approved", cls: "bg-rose-50 text-rose-700 ring-rose-200" };
    const s = byDate.get(d);
    if (s) return { label: SHIFT[s.shift].label, sub: [s.shift !== "off" ? shiftHours(s) : null, s.area].filter(Boolean).join(" · "), cls: SHIFT[s.shift].cls };
    if (data.off_days.includes(weekday(d))) return { label: "Off", sub: "Weekly off day", cls: SHIFT.off.cls };
    return { label: "Not planned yet", sub: "", cls: "bg-white text-navy-400 ring-navy-100" };
  }
  const t = entry(today);

  return (
    <div className="space-y-5">
      <div className={cn("rounded-2xl p-4 ring-1", t.cls)}>
        <p className="text-xs font-semibold tracking-wide uppercase opacity-70">Today · {formatDate(today, { weekday: "long", day: "numeric", month: "short", year: undefined })}</p>
        <p className="mt-1 text-2xl font-bold">{t.label}</p>
        {t.sub && <p className="text-sm opacity-80">{t.sub}</p>}
      </div>

      {activePass && (
        <div className="rounded-2xl bg-gradient-to-br from-cyan-600 to-ocean-800 p-4 text-white shadow-card">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase opacity-80"><Ship className="size-4" />Approved boat pass</p>
          <p className="mt-2 font-mono text-4xl font-bold tracking-widest">#{activePass.pass_code}</p>
          <p className="mt-1 font-semibold">To {activePass.destination}</p>
          <p className="text-sm opacity-90">
            {day(activePass.travel_date)}{activePass.depart_time ? ` ${hhmm(activePass.depart_time)}` : ""} → {activePass.return_date && activePass.return_date !== activePass.travel_date ? day(activePass.return_date) : "same day"}{activePass.return_time ? ` ${hhmm(activePass.return_time)}` : ""}
          </p>
          <p className="mt-2 text-xs opacity-75">Show this at the jetty.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <DialogButton title="Request leave" description="Your manager is notified and must approve it." label={<><CalendarPlus />Request leave</>} variant="secondary" buttonSize="lg" className="w-full" size="sm">
          <RequestForm action={staffRequestLeave} submit="Send request"><LeaveFields today={today} /></RequestForm>
        </DialogButton>
        <DialogButton title="Request a boat pass" description="Your manager is notified and must approve it." label={<><Ship />Boat pass</>} variant="secondary" buttonSize="lg" className="w-full" size="sm">
          <RequestForm action={staffRequestBoatPass} submit="Send request"><BoatFields today={today} /></RequestForm>
        </DialogButton>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-navy-900">My roster · next 2 weeks</h2>
        <ul className="divide-y divide-navy-50 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-navy-100">
          {next.map((d) => {
            const e = entry(d);
            return (
              <li key={d} className={cn("flex items-center justify-between gap-3 px-4 py-2.5", d === today && "bg-ocean-50/50")}>
                <span className="text-sm font-medium text-navy-800">{day(d)}</span>
                <span className="text-right">
                  <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold ring-1", e.cls)}>{e.label}</span>
                  {e.sub && <span className="block text-xs text-navy-500">{e.sub}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-navy-500">
          Weekly off: {data.off_days.length ? data.off_days.map((d) => WEEKDAYS_LONG[d]).join(", ") : "not set"} · Annual leave left this year: <strong>{left}</strong> of {data.annual_allowance} days
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-navy-900">My requests</h2>
        {data.leave.length + passes.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-navy-500 ring-1 ring-navy-100">No leave or boat pass requests yet.</p>
        ) : (
          <ul className="space-y-2">
            {[
              ...data.leave.map((l) => ({ kind: "leave" as const, id: l.id, at: l.created_at, title: `${LEAVE_TYPE[l.leave_type].label} · ${l.days} day${l.days === 1 ? "" : "s"}`, sub: `${day(l.start_date)} – ${day(l.end_date)}`, status: l.status, note: l.decision_note })),
              ...passes.map((b) => ({ kind: "boat" as const, id: b.id, at: b.created_at, title: `Boat pass to ${b.destination}`, sub: `${day(b.travel_date)}${b.depart_time ? ` ${hhmm(b.depart_time)}` : ""}${b.status === "approved" ? ` · #${b.pass_code}` : ""}`, status: b.status, note: b.decision_note })),
            ].sort((a, b) => b.at.localeCompare(a.at)).map((r) => (
              <li key={r.kind + r.id} className="rounded-2xl bg-white p-4 ring-1 ring-navy-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-900">{r.title}</p>
                    <p className="text-sm text-navy-600">{r.sub}</p>
                  </div>
                  <Badge tone={TEAM_REQUEST_STATUS[r.status].tone} dot>{TEAM_REQUEST_STATUS[r.status].label}</Badge>
                </div>
                {r.note && <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-700">Manager: {r.note}</p>}
                {r.status === "pending" && (
                  <ActionButton size="sm" variant="ghost" className="mt-2" action={staffCancelRequest.bind(null, r.kind, r.id)}
                    confirm={{ title: "Withdraw this request?", confirmLabel: "Withdraw" }}>
                    <Undo2 />Withdraw
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
