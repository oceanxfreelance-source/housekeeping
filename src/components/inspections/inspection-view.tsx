import { CheckCircle2, ClipboardCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { INSPECTION_STATUS, type InspectionStatus } from "@/lib/inspections";
import { timeAgo } from "@/lib/format";

/** Photo thumbnails that open full size in a new tab. */
export function PhotoThumbs({ paths, urls, size = "md" }: { paths: (string | null | undefined)[]; urls: Record<string, string>; size?: "sm" | "md" }) {
  const list = paths.filter((p): p is string => !!p && !!urls[p]);
  if (!list.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {list.map((p, i) => (
        <a key={p} href={urls[p]} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[p]} alt={`Inspection photo ${i + 1}`} loading="lazy"
            className={size === "sm" ? "size-14 rounded-lg object-cover ring-1 ring-navy-100" : "size-20 rounded-xl object-cover ring-1 ring-navy-100"} />
        </a>
      ))}
    </div>
  );
}

export function InspectionBadge({ status }: { status: InspectionStatus | null | undefined }) {
  if (!status) return null;
  const s = INSPECTION_STATUS[status];
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

export type InspectionLike = {
  id: string; status: InspectionStatus; notes: string | null; photo_paths: string[]; inspector_name: string;
  created_at: string; fixed_at: string | null; fixed_by_name: string | null; fix_note: string | null; fix_photo_path: string | null;
};

/** One inspection: result, notes and photos, then the attendant's fix if any. */
export function InspectionEntry({ i, urls }: { i: InspectionLike; urls: Record<string, string> }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {i.status === "passed" ? <CheckCircle2 className="size-4 text-emerald-600" /> : <ClipboardCheck className="size-4 text-rose-600" />}
        <span className="font-medium text-navy-900">{i.status === "passed" ? "Passed" : "Needs fixing"}</span>
        <span className="text-xs text-navy-500">by {i.inspector_name} · {timeAgo(i.created_at)}</span>
      </div>
      {i.notes && <p className="text-sm whitespace-pre-line text-navy-700">{i.notes}</p>}
      <PhotoThumbs paths={i.photo_paths} urls={urls} />
      {i.status === "fixed" && (
        <div className="rounded-xl bg-amber-50 px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-900">
            <Wrench className="size-3.5" />Fixed by {i.fixed_by_name ?? "staff"}{i.fixed_at ? ` · ${timeAgo(i.fixed_at)}` : ""}
          </p>
          {i.fix_note && <p className="mt-1 text-sm text-amber-900">{i.fix_note}</p>}
          <PhotoThumbs paths={[i.fix_photo_path]} urls={urls} size="sm" />
        </div>
      )}
    </div>
  );
}
