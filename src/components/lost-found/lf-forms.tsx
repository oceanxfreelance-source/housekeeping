"use client";
import * as React from "react";
import { Camera, PackageCheck, PackagePlus, X } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { returnFoundItem, saveFoundItem, staffLogFoundItem } from "@/lib/actions/lost-found";
import { LF_CATEGORIES, LF_CATEGORY, LF_RETURN_METHOD, type LostFoundItem } from "@/lib/lost-found";

type RoomOpt = { id: string; room_number: string; property_name?: string };

/**
 * Photo picker that opens the camera on phones and shrinks the picture in the
 * browser (max 1600 px JPEG) so uploads stay small and fast.
 */
function PhotoInput({ existing }: { existing?: string | null }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [preview, setPreview] = React.useState<string | null>(existing ?? null);
  const [busy, setBusy] = React.useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
      if (blob && ref.current) {
        const dt = new DataTransfer();
        dt.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
        ref.current.files = dt.files;
        setPreview(URL.createObjectURL(blob));
      }
    } catch {
      setPreview(URL.createObjectURL(file));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Item photo" className="size-20 shrink-0 rounded-xl object-cover ring-1 ring-navy-100" />
      ) : (
        <div className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-300 ring-1 ring-navy-100"><Camera className="size-7" /></div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-medium text-navy-800 ring-1 ring-navy-200 hover:bg-navy-50">
        <Camera className="size-4" />{busy ? "Preparing…" : preview ? "Change photo" : "Take or choose photo"}
        <input ref={ref} type="file" name="photo" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
      </label>
      {preview && !existing && (
        <button type="button" aria-label="Remove photo" className="text-navy-400 hover:text-navy-700"
          onClick={() => { if (ref.current) ref.current.value = ""; setPreview(null); }}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

function CategorySelect({ value }: { value?: string }) {
  return (
    <Select id="category" name="category" defaultValue={value ?? "other"}>
      {LF_CATEGORIES.map((c) => <option key={c} value={c}>{LF_CATEGORY[c]}</option>)}
    </Select>
  );
}

function RoomSelect({ rooms, value, multi }: { rooms: RoomOpt[]; value?: string | null; multi?: boolean }) {
  return (
    <Select id="room_id" name="room_id" defaultValue={value ?? ""}>
      <option value="">Not in a room (public area)</option>
      {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number}{multi && r.property_name ? ` · ${r.property_name}` : ""}</option>)}
    </Select>
  );
}

export function FoundItemForm({
  item, rooms, properties, nowLocal, photoUrl,
}: {
  item?: LostFoundItem;
  rooms: RoomOpt[];
  properties: { id: string; name: string }[];
  nowLocal: string;
  photoUrl?: string | null;
}) {
  const close = useCloseDialog();
  const multi = properties.length > 1;
  return (
    <ActionForm action={saveFoundItem.bind(null, item?.id ?? null)} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="description" label="What was found?" required className="sm:col-span-2">
          <Input id="description" name="description" defaultValue={item?.description} placeholder="e.g. Black iPhone 14 in blue case" maxLength={300} />
        </FormField>
        <FormField name="category" label="Category"><CategorySelect value={item?.category} /></FormField>
        <FormField name="room_id" label="Room"><RoomSelect rooms={rooms} value={item?.room_id} multi={multi} /></FormField>
        {multi && (
          <FormField name="property_id" label="Property" hint="Used when the item was not found in a room">
            <Select id="property_id" name="property_id" defaultValue={item?.property_id ?? properties[0]?.id}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </FormField>
        )}
        {!multi && properties[0] && <input type="hidden" name="property_id" value={properties[0].id} />}
        <FormField name="found_location" label="Where exactly?" hint="e.g. Bathroom drawer, Pool deck, Spa">
          <Input id="found_location" name="found_location" defaultValue={item?.found_location ?? ""} maxLength={120} />
        </FormField>
        <FormField name="found_at" label="Found on">
          <Input id="found_at" name="found_at" type="datetime-local" defaultValue={item ? undefined : nowLocal} />
        </FormField>
        <FormField name="found_by_name" label="Found by"><Input id="found_by_name" name="found_by_name" defaultValue={item?.found_by_name ?? ""} maxLength={80} /></FormField>
        <FormField name="storage_location" label="Stored at" hint="e.g. HK office safe, Shelf B">
          <Input id="storage_location" name="storage_location" defaultValue={item?.storage_location ?? ""} maxLength={120} />
        </FormField>
        <FormField name="guest_name" label="Guest (if known)"><Input id="guest_name" name="guest_name" defaultValue={item?.guest_name ?? ""} maxLength={120} /></FormField>
        <FormField name="guest_contact" label="Guest contact" hint="Email or phone"><Input id="guest_contact" name="guest_contact" defaultValue={item?.guest_contact ?? ""} maxLength={160} /></FormField>
        {item && (
          <FormField name="hold_until" label="Keep until"><Input id="hold_until" name="hold_until" type="date" defaultValue={item.hold_until ?? ""} /></FormField>
        )}
        <div className="sm:col-span-2">
          <Checkbox name="valuable" defaultChecked={item?.valuable ?? false} label="Valuable item"
            description="Phones, jewellery, money, passports. Kept 180 days instead of 90, and should go in the safe." />
        </div>
        <FormField name="notes" label="Notes" className="sm:col-span-2"><Textarea id="notes" name="notes" rows={2} defaultValue={item?.notes ?? ""} maxLength={1000} /></FormField>
        <div className="sm:col-span-2"><PhotoInput existing={photoUrl} /></div>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent">{item ? "Save" : <><PackagePlus />Log item</>}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function ReturnForm({ item }: { item: LostFoundItem }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={returnFoundItem.bind(null, item.id)} onSuccess={close}>
      <div className="space-y-4">
        <FormField name="returned_to" label="Returned to" required>
          <Input id="returned_to" name="returned_to" defaultValue={item.guest_name ?? ""} placeholder="Guest name" maxLength={120} />
        </FormField>
        <FormField name="return_method" label="How">
          <Select id="return_method" name="return_method" defaultValue="in_person">
            {Object.entries(LF_RETURN_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </FormField>
        <FormField name="notes" label="Notes" hint="e.g. ID checked, courier tracking number"><Textarea id="notes" name="notes" rows={2} maxLength={500} /></FormField>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent"><PackageCheck />Mark returned</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function StaffFoundForm({ rooms, roomId }: { rooms: RoomOpt[]; roomId?: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={staffLogFoundItem} onSuccess={close}>
      <div className="space-y-4">
        <FormField name="description" label="What did you find?" required>
          <Input id="description" name="description" placeholder="e.g. Gold ring, black sunglasses" maxLength={300} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField name="category" label="Category"><CategorySelect /></FormField>
          <FormField name="room_id" label="Room"><RoomSelect rooms={rooms} value={roomId} /></FormField>
        </div>
        <FormField name="found_location" label="Where exactly?" hint="e.g. Under the bed, Pool deck"><Input id="found_location" name="found_location" maxLength={120} /></FormField>
        <FormField name="storage_location" label="Where did you put it?" hint="e.g. HK office safe"><Input id="storage_location" name="storage_location" maxLength={120} /></FormField>
        <Checkbox name="valuable" label="Valuable (phone, jewellery, money, passport)" />
        <PhotoInput />
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent" size="lg"><PackagePlus />Log item</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
