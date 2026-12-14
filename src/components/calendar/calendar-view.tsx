"use client";
import * as React from "react";
import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight, SprayCan } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addDays, formatDate } from "@/lib/format";
import { EVENT_STYLE, type CalEvent, type CalEventType } from "./types";

type View = "day" | "week" | "month";

function startOfWeek(d: string) {
  const day = new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 Sun
  return addDays(d, -((day + 6) % 7)); // Monday
}

export function CalendarView({ view, anchor, today, events, qs }: { view: View; anchor: string; today: string; events: CalEvent[]; qs: string }) {
  const [selected, setSelected] = React.useState<CalEvent | null>(null);
  const [dayMenu, setDayMenu] = React.useState<string | null>(null);
  const [hidden, setHidden] = React.useState<Set<CalEventType>>(new Set());
  const visible = events.filter((e) => !hidden.has(e.type));
  const byDate = React.useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of visible) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [visible]);

  const nav = (delta: number) => {
    let d = anchor;
    if (view === "day") d = addDays(anchor, delta);
    else if (view === "week") d = addDays(anchor, 7 * delta);
    else {
      const x = new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`);
      x.setUTCMonth(x.getUTCMonth() + delta);
      d = x.toISOString().slice(0, 10);
    }
    return `/calendar?view=${view}&date=${d}${qs}`;
  };
  const title =
    view === "month"
      ? new Date(`${anchor}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
      : view === "week"
        ? `${formatDate(startOfWeek(anchor), { year: undefined })} – ${formatDate(addDays(startOfWeek(anchor), 6))}`
        : formatDate(anchor, { weekday: "long" });

  const Chip = ({ e, compact }: { e: CalEvent; compact?: boolean }) => (
    <button
      onClick={(ev) => { ev.stopPropagation(); setSelected(e); }}
      className={cn("flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium ring-1 ring-inset transition", EVENT_STYLE[e.type].chip, compact && "py-px")}
      title={`${EVENT_STYLE[e.type].label}: ${e.title}`}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", EVENT_STYLE[e.type].dot)} />
      <span className="truncate">{e.title}</span>
    </button>
  );

  return (
    <div className="rounded-2xl bg-white shadow-card ring-1 ring-navy-100">
      <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <ButtonLink href={nav(-1)} variant="secondary" size="icon" aria-label="Previous" scroll={false}><ChevronLeft /></ButtonLink>
          <ButtonLink href={nav(1)} variant="secondary" size="icon" aria-label="Next" scroll={false}><ChevronRight /></ButtonLink>
          <ButtonLink href={`/calendar?view=${view}&date=${today}${qs}`} variant="secondary" size="sm" scroll={false}>Today</ButtonLink>
          <h2 className="ml-2 text-lg font-semibold text-navy-950">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-navy-100/60 p-1">
            {(["day", "week", "month"] as View[]).map((v) => (
              <Link key={v} scroll={false} href={`/calendar?view=${v}&date=${anchor}${qs}`}
                className={cn("rounded-lg px-3 py-1 text-sm font-medium capitalize", v === view ? "bg-white text-navy-950 shadow-sm" : "text-navy-500 hover:text-navy-800")}>
                {v}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-navy-100 px-4 py-2.5">
        {(Object.keys(EVENT_STYLE) as CalEventType[]).map((t) => (
          <button key={t} onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(t)) n.delete(t); else n.add(t); return n; })}
            className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition", hidden.has(t) ? "text-navy-400 ring-navy-200 line-through" : EVENT_STYLE[t].chip)}>
            <span className={cn("size-2 rounded-full", EVENT_STYLE[t].dot)} />{EVENT_STYLE[t].label}
          </button>
        ))}
      </div>

      {view === "month" && <MonthGrid anchor={anchor} today={today} byDate={byDate} Chip={Chip} onDay={setDayMenu} />}
      {view === "week" && (
        <div className="grid grid-cols-1 divide-y divide-navy-100 md:grid-cols-7 md:divide-x md:divide-y-0">
          {Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchor), i)).map((d) => (
            <div key={d} className={cn("p-2 md:min-h-40", d === today && "bg-ocean-50/40")}>
              <button onClick={() => setDayMenu(d)} className="mb-2 flex w-full items-baseline justify-between rounded-lg px-1 py-0.5 text-left hover:bg-navy-50">
                <span className="text-xs font-medium text-navy-500 uppercase">{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span>
                <span className={cn("text-sm font-semibold", d === today ? "flex size-6 items-center justify-center rounded-full bg-ocean-600 text-white" : "text-navy-900")}>{Number(d.slice(8))}</span>
              </button>
              <div className="space-y-1">{(byDate.get(d) ?? []).map((e) => <Chip key={`${e.type}-${e.id}`} e={e} />)}</div>
            </div>
          ))}
        </div>
      )}
      {view === "day" && (
        <div className="p-4">
          <div className="mb-4 flex flex-wrap gap-2">
            <ButtonLink size="sm" href={`/stays/new?date=${anchor}`}><CalendarPlus /> New stay</ButtonLink>
            <ButtonLink size="sm" variant="secondary" href={`/housekeeping/new?date=${anchor}`}><SprayCan /> Schedule cleaning</ButtonLink>
          </div>
          {(byDate.get(anchor) ?? []).length === 0 ? <p className="py-12 text-center text-sm text-navy-400">Nothing scheduled for this day.</p> : (
            <div className="grid gap-4 md:grid-cols-2">
              {(Object.keys(EVENT_STYLE) as CalEventType[]).map((t) => {
                const list = (byDate.get(anchor) ?? []).filter((e) => e.type === t);
                if (!list.length) return null;
                return (
                  <div key={t}>
                    <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-navy-500 uppercase"><span className={cn("size-2 rounded-full", EVENT_STYLE[t].dot)} />{EVENT_STYLE[t].label}s · {list.length}</p>
                    <ul className="space-y-2">
                      {list.map((e) => (
                        <li key={e.id}>
                          <button onClick={() => setSelected(e)} className="w-full rounded-xl p-3 text-left ring-1 ring-navy-100 transition hover:bg-navy-50/60">
                            <p className="text-sm font-medium text-navy-900">{e.title}</p>
                            <p className="text-xs text-navy-500">{e.subtitle}{e.time ? ` · ${e.time}` : ""}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Dialog open={!!selected} onClose={() => setSelected(null)} title={selected?.title ?? ""} description={selected ? `${EVENT_STYLE[selected.type].label} · ${formatDate(selected.date, { weekday: "long" })}` : undefined} size="sm">
        {selected && (
          <>
            <dl className="space-y-3">
              {selected.details.map((d) => (
                <div key={d.label} className="flex justify-between gap-4 text-sm"><dt className="text-navy-500">{d.label}</dt><dd className="text-right font-medium text-navy-900">{d.value}</dd></div>
              ))}
            </dl>
            <div className="mt-6 flex justify-end gap-2">
              {selected.editHref && <ButtonLink href={selected.editHref} variant="secondary">Edit</ButtonLink>}
              <ButtonLink href={selected.href}>Open</ButtonLink>
            </div>
          </>
        )}
      </Dialog>
      <Dialog open={!!dayMenu} onClose={() => setDayMenu(null)} title={dayMenu ? formatDate(dayMenu, { weekday: "long" }) : ""} size="sm">
        {dayMenu && (
          <div className="space-y-2">
            <ButtonLink className="w-full" href={`/stays/new?date=${dayMenu}`}><CalendarPlus /> New stay arriving this day</ButtonLink>
            <ButtonLink className="w-full" variant="secondary" href={`/housekeeping/new?date=${dayMenu}`}><SprayCan /> Schedule cleaning this day</ButtonLink>
            <ButtonLink className="w-full" variant="ghost" href={`/calendar?view=day&date=${dayMenu}${qs}`}>Open day view</ButtonLink>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function MonthGrid({ anchor, today, byDate, Chip, onDay }: {
  anchor: string; today: string; byDate: Map<string, CalEvent[]>;
  Chip: (p: { e: CalEvent; compact?: boolean }) => React.ReactElement; onDay: (d: string) => void;
}) {
  const first = `${anchor.slice(0, 7)}-01`;
  const start = startOfWeek(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const month = anchor.slice(0, 7);
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <div className="min-w-[700px]">
        <div className="grid grid-cols-7 border-b border-navy-100 text-center text-xs font-semibold tracking-wide text-navy-400 uppercase">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = byDate.get(d) ?? [];
            return (
              <div key={d} onClick={() => onDay(d)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onDay(d)}
                className={cn("min-h-28 cursor-pointer border-r border-b border-navy-100 p-1.5 transition hover:bg-navy-50/50", d.slice(0, 7) !== month && "bg-navy-50/40 text-navy-300", d === today && "bg-ocean-50/50")}>
                <span className={cn("mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold", d === today ? "bg-ocean-600 text-white" : "text-navy-700")}>{Number(d.slice(8))}</span>
                <div className="space-y-0.5">
                  {list.slice(0, 3).map((e) => <Chip key={`${e.type}-${e.id}`} e={e} compact />)}
                  {list.length > 3 && <p className="px-1 text-[11px] font-medium text-navy-500">+{list.length - 3} more</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
