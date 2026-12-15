"use client";
import * as React from "react";
import { Camera, CheckCircle2, Send, ThumbsUp, Wrench, X } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { Textarea } from "@/components/ui/input";
import { fixInspection, inspectTask } from "@/lib/actions/inspections";
import { MAX_INSPECTION_PHOTOS } from "@/lib/inspections";
import { cn } from "@/lib/utils";

/** Shrinks a photo in the browser (max 1600 px JPEG) so uploads stay small on island data. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Camera / gallery picker for up to `max` photos, sent as the "photos" form field. */
export function PhotosInput({ max = MAX_INSPECTION_PHOTOS }: { max?: number }) {
  const field = React.useRef<HTMLInputElement>(null);
  const [items, setItems] = React.useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!field.current) return;
    const dt = new DataTransfer();
    items.forEach((i) => dt.items.add(i.file));
    field.current.files = dt.files;
  }, [items]);

  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).slice(0, max - items.length);
    e.target.value = "";
    if (!picked.length) return;
    setBusy(true);
    const shrunk = await Promise.all(picked.map(shrink));
    setItems((cur) => [...cur, ...shrunk.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, max));
    setBusy(false);
  }

  return (
    <div>
      <input ref={field} type="file" name="photos" multiple className="hidden" tabIndex={-1} aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        {items.map((i, n) => (
          <div key={i.url} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.url} alt={`Photo ${n + 1}`} className="size-16 rounded-xl object-cover ring-1 ring-navy-100" />
            <button type="button" aria-label="Remove photo" onClick={() => setItems((cur) => cur.filter((x) => x !== i))}
              className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-navy-900 text-white shadow">
              <X className="size-3" />
            </button>
          </div>
        ))}
        {items.length < max && (
          <label className="flex size-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-navy-300 bg-navy-50/60 text-[11px] font-medium text-navy-600 hover:bg-navy-50">
            <Camera className="size-5" />{busy ? "…" : "Photo"}
            <input type="file" accept="image/*" capture="environment" multiple={max > 1} className="sr-only" onChange={add} />
          </label>
        )}
      </div>
      <p className="mt-1 text-xs text-navy-400">{max > 1 ? `Up to ${max} photos` : "Optional photo"}</p>
    </div>
  );
}

export function InspectForm({ taskId, roomNumber, attendant }: { taskId: string; roomNumber: string; attendant?: string | null }) {
  const close = useCloseDialog();
  const [result, setResult] = React.useState<"passed" | "needs_fix">("passed");
  const fail = result === "needs_fix";
  return (
    <ActionForm action={inspectTask.bind(null, taskId)} onSuccess={close}>
      <input type="hidden" name="result" value={result} />
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Inspection result">
        {([
          ["passed", "Passed", ThumbsUp, "bg-emerald-600 text-white ring-emerald-600"],
          ["needs_fix", "Needs fixing", Wrench, "bg-rose-600 text-white ring-rose-600"],
        ] as const).map(([key, label, Icon, on]) => (
          <button key={key} type="button" role="radio" aria-checked={result === key} onClick={() => setResult(key)}
            className={cn("flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold ring-1 transition",
              result === key ? on : "bg-white text-navy-700 ring-navy-200 hover:bg-navy-50")}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-4">
        <FormField name="notes" label={fail ? "What needs fixing?" : "Notes"} hint={fail ? "Be specific, e.g. dust under the bed, towel missing" : "Optional"} required={fail}>
          <Textarea id="notes" name="notes" rows={3} maxLength={1000} />
        </FormField>
        <PhotosInput />
      </div>
      {fail && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {attendant ? <>This goes straight to <strong>{attendant}</strong>&apos;s phone with your photos.</> : <>No attendant is recorded on this cleaning, so the follow-up stays with the manager.</>}
          {" "}Room {roomNumber} goes back to <strong>cleaning required</strong> until it&apos;s fixed.
        </p>
      )}
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant={fail ? "danger" : "accent"}>
          {fail ? <><Send />Send to fix</> : <><CheckCircle2 />Room passed</>}
        </SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function FixForm({ id, taskId }: { id: string; taskId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={fixInspection.bind(null, id, taskId)} onSuccess={close}>
      <div className="space-y-4">
        <FormField name="note" label="What did you do?" hint="Optional">
          <Textarea id="note" name="note" rows={2} maxLength={1000} />
        </FormField>
        <PhotosInput max={1} />
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Back</Button>
        <SubmitButton variant="accent"><CheckCircle2 />Mark fixed</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
