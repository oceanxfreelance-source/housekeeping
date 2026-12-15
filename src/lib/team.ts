import type { LeaveType, ShiftType, TeamRequestStatus } from "./types";
import type { Tone } from "./constants";

export const LEAVE_TYPE: Record<LeaveType, { label: string; tone: Tone }> = {
  annual: { label: "Annual leave", tone: "sky" },
  sick: { label: "Sick leave", tone: "rose" },
  emergency: { label: "Emergency leave", tone: "orange" },
  off_day: { label: "Off day", tone: "slate" },
  unpaid: { label: "Unpaid leave", tone: "amber" },
  other: { label: "Other", tone: "navy" },
};
export const LEAVE_TYPES = Object.keys(LEAVE_TYPE) as LeaveType[];

export const SHIFT: Record<ShiftType, { label: string; short: string; hours: string; tone: Tone; cls: string }> = {
  morning: { label: "Morning", short: "AM", hours: "07:00–15:00", tone: "amber", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  afternoon: { label: "Afternoon", short: "PM", hours: "11:00–19:00", tone: "sky", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  evening: { label: "Evening", short: "EVE", hours: "15:00–23:00", tone: "violet", cls: "bg-violet-50 text-violet-800 ring-violet-200" },
  night: { label: "Night", short: "NGT", hours: "23:00–07:00", tone: "navy", cls: "bg-navy-100 text-navy-800 ring-navy-200" },
  split: { label: "Split", short: "SPL", hours: "Split shift", tone: "teal", cls: "bg-teal-50 text-teal-800 ring-teal-200" },
  off: { label: "Off", short: "OFF", hours: "Day off", tone: "slate", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
};
export const SHIFTS = Object.keys(SHIFT) as ShiftType[];

export const TEAM_REQUEST_STATUS: Record<TeamRequestStatus, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for approval", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  rejected: { label: "Rejected", tone: "rose" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

/** 0 = Sunday … 6 = Saturday, matching team_members.off_days. */
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Day of week (0 = Sunday) for a YYYY-MM-DD date, independent of the server timezone. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The Monday on or before a YYYY-MM-DD date. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

export function hhmm(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : "";
}

export function shiftHours(s: { shift: ShiftType; start_time: string | null; end_time: string | null }): string {
  if (s.start_time && s.end_time) return `${hhmm(s.start_time)}–${hhmm(s.end_time)}`;
  return SHIFT[s.shift].hours;
}
