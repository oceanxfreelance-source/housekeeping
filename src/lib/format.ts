/** Date helpers. Calendar dates (YYYY-MM-DD) are property-local and never shifted;
 *  timestamps are rendered in the property's timezone. */

export function todayIn(tz: string): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: tz });
}

export function nowTimeIn(tz: string): string {
  return new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function formatDate(date: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!date) return "—";
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", ...opts });
}

export function formatDateShort(date: string | null | undefined): string {
  return formatDate(date, { year: undefined, weekday: "short" });
}

export function formatDateTime(ts: string | null | undefined, tz: string): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz,
  });
}

export function formatTime(ts: string | null | undefined, tz: string): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
}

/** Local calendar date of a timestamp in a timezone. */
export function dateIn(ts: string, tz: string): string {
  return new Date(ts).toLocaleDateString("en-CA", { timeZone: tz });
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const m = Math.round(seconds / 60);
  if (m < 1) return "< 1 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function relativeDay(date: string, today: string): string {
  const d = diffDays(today, date);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d > 1 && d < 7) return formatDate(date, { weekday: "long", day: undefined, month: undefined, year: undefined });
  return formatDate(date, { year: undefined });
}

export function timeAgo(ts: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(ts)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function formatMoney(amount: number, currency = "MVR"): string {
  return `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function nights(arrival: string, departure: string): number {
  return Math.max(0, diffDays(arrival, departure));
}

/** Whole days from now until an ISO timestamp (rounded up; 0 when missing). */
export function daysUntil(iso: string | null | undefined): number {
  return iso ? Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000) : 0;
}

/** ISO timestamp for n days before now. */
export function isoDaysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}
