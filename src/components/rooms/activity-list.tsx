import { Activity, BedDouble, ClipboardList, SprayCan, User, Wrench, Building2 } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ActivityEntry } from "@/lib/types";

const ICONS: Record<string, React.ElementType> = { room: BedDouble, stay: ClipboardList, task: SprayCan, guest: User, maintenance: Wrench, property: Building2 };

export function ActivityList({ items, tz }: { items: ActivityEntry[]; tz: string }) {
  if (!items.length) return <p className="px-5 py-10 text-center text-sm text-navy-400">No activity recorded yet.</p>;
  return (
    <ol className="relative px-5 py-4">
      {items.map((a, i) => {
        const Icon = ICONS[a.entity_type] ?? Activity;
        return (
          <li key={a.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < items.length - 1 && <span className="absolute top-8 bottom-0 left-4 w-px bg-navy-100" />}
            <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-500 ring-4 ring-white"><Icon className="size-4" /></span>
            <div className="min-w-0 pt-1">
              <p className="text-sm text-navy-800">{a.message}</p>
              <p className="mt-0.5 text-xs text-navy-400">{formatDateTime(a.created_at, tz)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
