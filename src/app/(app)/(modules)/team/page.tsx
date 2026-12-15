import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, CalendarRange, Check, ChevronLeft, ChevronRight, Copy, Plane, Settings2, Ship, UserPlus, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { defaultTimezone, requireProfile } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { PageHeader, EmptyState, StatCard, Table, Th, Td } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ActionButton } from "@/components/ui/action-button";
import { DialogButton } from "@/components/ui/dialog-button";
import { LinkTabs } from "@/components/ui/tabs";
import { OwnerBoatForm, OwnerLeaveForm, RejectForm, RosterGrid, ScheduleForm } from "@/components/team/team-forms-ops";
import { cancelTeamRequest, copyWeek, decideRequest } from "@/lib/actions/team-ops";
import { LEAVE_TYPE, SHIFT, TEAM_REQUEST_STATUS, WEEKDAYS, hhmm, shiftHours, weekStart, weekday } from "@/lib/team";
import { addDays, formatDate, todayIn } from "@/lib/format";
import type { BoatPass, LeaveRequest, RosterShift, TeamMember } from "@/lib/types";

export const metadata: Metadata = { title: "Team & roster" };

const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

function StatusBadge({ status }: { status: LeaveRequest["status"] }) {
  return <Badge tone={TEAM_REQUEST_STATUS[status].tone} dot>{TEAM_REQUEST_STATUS[status].label}</Badge>;
}

function DecisionButtons({ kind, id }: { kind: "leave" | "boat"; id: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <ActionButton size="sm" variant="accent" action={decideRequest.bind(null, kind, id, true)}><Check />Approve</ActionButton>
      <DialogButton title="Reject request" label={<><X />Reject</>} variant="secondary" buttonSize="sm" size="sm"><RejectForm kind={kind} id={id} /></DialogButton>
    </div>
  );
}

function boatTimes(b: BoatPass) {
  const out = `${formatDate(b.travel_date, { weekday: "short", day: "numeric", month: "short", year: undefined })}${b.depart_time ? ` ${hhmm(b.depart_time)}` : ""}`;
  const back = b.return_date && b.return_date !== b.travel_date
    ? `${formatDate(b.return_date, { weekday: "short", day: "numeric", month: "short", year: undefined })}${b.return_time ? ` ${hhmm(b.return_time)}` : ""}`
    : b.return_time ? `same day ${hhmm(b.return_time)}` : "same day";
  return `${out} → ${back}`;
}

export default async function TeamModulePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const profile = await requireProfile();
  if (profile.account_type !== "owner") redirect("/staff");
  const tab = sp.tab === "leave" || sp.tab === "boat" ? sp.tab : "roster";
  const tz = await defaultTimezone();
  const today = todayIn(tz);
  const week = weekStart(isDate(sp.week) ? sp.week! : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const team = await getTeam();
  const active = team.filter((m) => m.active);
  const members = active.map((m) => ({ id: m.id, display_name: m.display_name, role: m.role, off_days: m.off_days ?? [] }));
  const name = new Map(team.map((m) => [m.id, m.display_name]));
  const supabase = await createClient();
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const [shiftsRes, leaveRes, boatRes, todayShiftsRes] = await Promise.all([
    supabase.from("roster_shifts").select("*").gte("shift_date", days[0]).lte("shift_date", days[6]),
    supabase.from("leave_requests").select("*").or(`status.eq.pending,end_date.gte.${addDays(today, -60)},start_date.gte.${yearStart}`).order("start_date", { ascending: false }).limit(500),
    supabase.from("boat_passes").select("*").or(`status.eq.pending,travel_date.gte.${addDays(today, -30)}`).order("travel_date", { ascending: false }).limit(300),
    supabase.from("roster_shifts").select("*").eq("shift_date", today),
  ]);
  const shifts = (shiftsRes.data as RosterShift[]) ?? [];
  const leave = (leaveRes.data as LeaveRequest[]) ?? [];
  const boats = (boatRes.data as BoatPass[]) ?? [];
  const todayShifts = (todayShiftsRes.data as RosterShift[]) ?? [];

  const pendingLeave = leave.filter((l) => l.status === "pending").sort((a, b) => a.start_date.localeCompare(b.start_date));
  const pendingBoat = boats.filter((b) => b.status === "pending").sort((a, b) => a.travel_date.localeCompare(b.travel_date));
  const approvedLeave = leave.filter((l) => l.status === "approved");
  const approvedBoats = boats.filter((b) => b.status === "approved");
  const onLeaveToday = approvedLeave.filter((l) => l.start_date <= today && l.end_date >= today);
  const offIslandToday = approvedBoats.filter((b) => b.travel_date <= today && (b.return_date ?? b.travel_date) >= today);
  const workingToday = todayShifts.filter((s) => s.shift !== "off" && !onLeaveToday.some((l) => l.member_id === s.member_id));
  const weeklyOffToday = active.filter((m) => (m.off_days ?? []).includes(weekday(today)) && !todayShifts.some((s) => s.member_id === m.id));

  const tabs = [
    { key: "roster", label: "Roster", href: "/team" },
    { key: "leave", label: "Leave & off days", href: "/team?tab=leave", count: pendingLeave.length || undefined },
    { key: "boat", label: "Boat passes", href: "/team?tab=boat", count: pendingBoat.length || undefined },
  ];

  const header = (
    <PageHeader title="Team & roster" description="Daily roster, off days, leave and boat passes for your staff"
      actions={
        active.length > 0 && (
          <>
            <DialogButton title="Add leave" description="Leave you add here is approved straight away." label={<><CalendarPlus />Add leave</>} variant="secondary">
              <OwnerLeaveForm members={members} today={today} />
            </DialogButton>
            <DialogButton title="Issue a boat pass" description="Passes you issue are approved straight away." label={<><Ship />Boat pass</>} variant="secondary">
              <OwnerBoatForm members={members} today={today} />
            </DialogButton>
          </>
        )
      } />
  );

  if (active.length === 0) {
    return (
      <>
        {header}
        <Card><EmptyState icon={Users} title="Add your team first" description="Create staff accounts, then plan their roster, off days, leave and boat passes here." action={<ButtonLink href="/settings/team"><UserPlus />Add staff</ButtonLink>} /></Card>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Working today" value={workingToday.length} icon={Users} tone="green" href="/team" hint={`of ${active.length} active staff`} />
        <StatCard label="Off today" value={weeklyOffToday.length + todayShifts.filter((s) => s.shift === "off").length} icon={CalendarRange} tone="slate" href="/team" />
        <StatCard label="On leave today" value={onLeaveToday.length} icon={Plane} tone="rose" href="/team?tab=leave" hint={pendingLeave.length ? `${pendingLeave.length} waiting for approval` : undefined} />
        <StatCard label="Off island today" value={offIslandToday.length} icon={Ship} tone="sky" href="/team?tab=boat" hint={pendingBoat.length ? `${pendingBoat.length} pass${pendingBoat.length === 1 ? "" : "es"} to approve` : undefined} />
      </div>

      <LinkTabs active={tab} tabs={tabs} />

      {tab === "roster" && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <ButtonLink href={`/team?week=${addDays(week, -7)}`} variant="secondary" size="icon" aria-label="Previous week" scroll={false}><ChevronLeft /></ButtonLink>
              <ButtonLink href={`/team?week=${addDays(week, 7)}`} variant="secondary" size="icon" aria-label="Next week" scroll={false}><ChevronRight /></ButtonLink>
              <p className="ml-2 text-sm font-semibold text-navy-900">
                {formatDate(days[0], { day: "numeric", month: "short", year: undefined })} – {formatDate(days[6], { day: "numeric", month: "short", year: "numeric" })}
              </p>
              {week !== weekStart(today) && <Link href="/team" scroll={false} className="ml-2 text-sm font-medium text-ocean-700 hover:underline">This week</Link>}
            </div>
            <ActionButton variant="secondary" action={copyWeek.bind(null, addDays(week, -7), week)}
              confirm={{ title: "Copy last week's roster?", description: "Shifts from the previous week are copied into this week. Days you have already planned are kept.", confirmLabel: "Copy" }}>
              <Copy />Copy last week
            </ActionButton>
          </div>
          <RosterGrid members={members} days={days} today={today} shifts={shifts} leave={approvedLeave} boats={approvedBoats} />
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-500">
            <span>Tap a day to plan a shift.</span>
            {(["morning", "afternoon", "evening", "night"] as const).map((s) => <span key={s}><strong>{SHIFT[s].label}</strong> {SHIFT[s].hours}</span>)}
          </p>
          {todayShifts.length > 0 && (
            <Card className="mt-6">
              <CardHeader title="Today's roster" description={formatDate(today, { weekday: "long", day: "numeric", month: "long", year: undefined })} />
              <ul className="divide-y divide-navy-50">
                {todayShifts.sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? "")).map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <span className="font-medium text-navy-900">{name.get(s.member_id) ?? "—"}</span>
                    <span className="flex flex-wrap items-center gap-2 text-navy-600">
                      <Badge tone={SHIFT[s.shift].tone}>{SHIFT[s.shift].label}</Badge>
                      {s.shift !== "off" && shiftHours(s)}{s.area ? ` · ${s.area}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {tab === "leave" && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Waiting for approval" description={pendingLeave.length ? undefined : "No leave requests to review"} />
            {pendingLeave.length > 0 && (
              <ul className="divide-y divide-navy-50">
                {pendingLeave.map((l) => (
                  <li key={l.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-navy-900">{name.get(l.member_id)} <Badge tone={LEAVE_TYPE[l.leave_type].tone}>{LEAVE_TYPE[l.leave_type].label}</Badge></p>
                      <p className="text-sm text-navy-600">{formatDate(l.start_date, { weekday: "short", day: "numeric", month: "short", year: undefined })} – {formatDate(l.end_date, { weekday: "short", day: "numeric", month: "short", year: undefined })} · {l.days} day{l.days === 1 ? "" : "s"}</p>
                      {l.reason && <p className="text-sm text-navy-500">“{l.reason}”</p>}
                    </div>
                    <DecisionButtons kind="leave" id={l.id} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title={`Leave balance ${today.slice(0, 4)}`} description="Annual leave used this year, and each person's weekly off days" />
            <Table>
              <thead><tr><Th>Team member</Th><Th>Weekly off</Th><Th>Annual leave</Th><Th>Sick (this year)</Th><Th /></tr></thead>
              <tbody>
                {active.map((m: TeamMember) => {
                  const mine = approvedLeave.filter((l) => l.member_id === m.id && l.start_date >= yearStart);
                  const used = mine.filter((l) => l.leave_type === "annual").reduce((a, l) => a + l.days, 0);
                  const sick = mine.filter((l) => l.leave_type === "sick").reduce((a, l) => a + l.days, 0);
                  const allowance = m.annual_leave_days ?? 30;
                  return (
                    <tr key={m.id}>
                      <Td className="font-medium text-navy-900">{m.display_name}</Td>
                      <Td>{(m.off_days ?? []).length ? (m.off_days ?? []).map((d) => WEEKDAYS[d]).join(", ") : <span className="text-navy-400">Not set</span>}</Td>
                      <Td><span className="font-semibold">{allowance - used}</span> <span className="text-navy-500">left of {allowance} ({used} used)</span></Td>
                      <Td>{sick} day{sick === 1 ? "" : "s"}</Td>
                      <Td className="text-right">
                        <DialogButton title={`${m.display_name}: off days & leave`} label={<><Settings2 />Edit</>} variant="secondary" buttonSize="sm" size="sm">
                          <ScheduleForm member={m} />
                        </DialogButton>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card>

          <Card>
            <CardHeader title="Leave history" />
            {leave.filter((l) => l.status !== "pending").length === 0 ? (
              <EmptyState icon={Plane} title="No leave yet" description="Approved and past leave shows here." />
            ) : (
              <Table>
                <thead><tr><Th>Team member</Th><Th>Type</Th><Th>Dates</Th><Th>Days</Th><Th>Status</Th><Th /></tr></thead>
                <tbody>
                  {leave.filter((l) => l.status !== "pending").map((l) => (
                    <tr key={l.id}>
                      <Td className="font-medium text-navy-900">{name.get(l.member_id)}</Td>
                      <Td>{LEAVE_TYPE[l.leave_type].label}</Td>
                      <Td>{formatDate(l.start_date, { day: "numeric", month: "short", year: undefined })} – {formatDate(l.end_date, { day: "numeric", month: "short", year: "numeric" })}</Td>
                      <Td>{l.days}</Td>
                      <Td><StatusBadge status={l.status} />{l.decision_note && <p className="mt-1 text-xs text-navy-500">{l.decision_note}</p>}</Td>
                      <Td className="text-right">
                        {l.status === "approved" && l.end_date >= today && (
                          <ActionButton size="sm" variant="ghost" action={cancelTeamRequest.bind(null, "leave", l.id)} confirm={{ title: "Cancel this leave?", confirmLabel: "Cancel leave", danger: true }}>Cancel</ActionButton>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}

      {tab === "boat" && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Waiting for approval" description={pendingBoat.length ? undefined : "No boat pass requests to review"} />
            {pendingBoat.length > 0 && (
              <ul className="divide-y divide-navy-50">
                {pendingBoat.map((b) => (
                  <li key={b.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-navy-900">{name.get(b.member_id)} → {b.destination}</p>
                      <p className="text-sm text-navy-600">{boatTimes(b)}</p>
                      {b.reason && <p className="text-sm text-navy-500">“{b.reason}”</p>}
                    </div>
                    <DecisionButtons kind="boat" id={b.id} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Off the island today" description={offIslandToday.length ? undefined : "Everyone is on the island today"} icon={<Ship />} />
            {offIslandToday.length > 0 && (
              <ul className="divide-y divide-navy-50">
                {offIslandToday.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <span className="font-medium text-navy-900">{name.get(b.member_id)} <span className="font-normal text-navy-500">· {b.destination}</span></span>
                    <span className="text-navy-600">{boatTimes(b)} · <span className="font-mono font-semibold">#{b.pass_code}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Boat passes" description="Last 30 days and upcoming" />
            {boats.filter((b) => b.status !== "pending").length === 0 ? (
              <EmptyState icon={Ship} title="No boat passes yet" description="Staff can request a pass from their app, or you can issue one." />
            ) : (
              <Table>
                <thead><tr><Th>Pass</Th><Th>Team member</Th><Th>Destination</Th><Th>Boat out → back</Th><Th>Status</Th><Th /></tr></thead>
                <tbody>
                  {boats.filter((b) => b.status !== "pending").map((b) => (
                    <tr key={b.id}>
                      <Td className="font-mono font-semibold">#{b.pass_code}</Td>
                      <Td className="font-medium text-navy-900">{name.get(b.member_id)}</Td>
                      <Td>{b.destination}</Td>
                      <Td>{boatTimes(b)}</Td>
                      <Td><StatusBadge status={b.status} />{b.decision_note && <p className="mt-1 text-xs text-navy-500">{b.decision_note}</p>}</Td>
                      <Td className="text-right">
                        {b.status === "approved" && (b.return_date ?? b.travel_date) >= today && (
                          <ActionButton size="sm" variant="ghost" action={cancelTeamRequest.bind(null, "boat", b.id)} confirm={{ title: "Cancel this boat pass?", confirmLabel: "Cancel pass", danger: true }}>Cancel</ActionButton>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
