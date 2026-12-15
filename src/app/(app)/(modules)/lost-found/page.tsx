import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive, Gem, HandHeart, MapPin, PackageCheck, PackagePlus, PackageSearch, Pencil, RotateCcw, Trash2, TimerOff, User } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { defaultTimezone, getProperties, requireProfile } from "@/lib/auth";
import { PageHeader, EmptyState, StatCard } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/action-button";
import { DialogButton } from "@/components/ui/dialog-button";
import { LinkTabs } from "@/components/ui/tabs";
import { FilterBar, SearchFilter } from "@/components/ui/filters";
import { FoundItemForm, ReturnForm } from "@/components/lost-found/lf-forms";
import { deleteFoundItem, setFoundItemStatus } from "@/lib/actions/lost-found";
import { LF_CATEGORY, LF_RETURN_METHOD, LF_STATUS, lfCode, type LostFoundItem } from "@/lib/lost-found";
import { formatDate, formatDateTime, nowTimeIn, todayIn } from "@/lib/format";
import { isUuid, searchTerm } from "@/lib/utils";

export const metadata: Metadata = { title: "Lost & found" };

type Row = LostFoundItem & { room: { room_number: string } | null; property: { name: string; timezone: string } };

const TABS = [
  { key: "stored", label: "In storage" },
  { key: "returned", label: "Returned" },
  { key: "closed", label: "Donated / disposed" },
  { key: "all", label: "All" },
];

export default async function LostFoundPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const profile = await requireProfile();
  if (profile.account_type !== "owner") redirect("/staff");
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "stored";
  const tz = await defaultTimezone();
  const today = todayIn(tz);
  const nowLocal = `${today}T${nowTimeIn(tz)}`;
  const supabase = await createClient();
  const properties = await getProperties();

  let q = supabase.from("lost_found_items")
    .select("*, room:rooms!lost_found_items_room_id_owner_id_fkey(room_number), property:properties!lost_found_items_property_id_owner_id_fkey(name,timezone)")
    .order("found_at", { ascending: false }).limit(300);
  const single = isUuid(sp.item) ? sp.item : null;
  if (single) q = q.eq("id", single);
  else if (tab === "stored" || tab === "returned") q = q.eq("status", tab);
  else if (tab === "closed") q = q.in("status", ["donated", "disposed"]);
  const term = sp.q ? searchTerm(sp.q) : "";
  if (term && !single) {
    const no = Number(term.replace(/^lf-?0*/i, ""));
    q = q.or(`description.ilike.%${term}%,guest_name.ilike.%${term}%,storage_location.ilike.%${term}%,found_location.ilike.%${term}%${Number.isInteger(no) && no > 0 ? `,item_no.eq.${no}` : ""}`);
  }

  const [itemsRes, roomsRes, countsRes] = await Promise.all([
    q,
    supabase.from("rooms").select("id,room_number,property:properties!rooms_property_id_owner_id_fkey(name)").order("room_number"),
    supabase.from("lost_found_items").select("status,valuable,hold_until"),
  ]);
  const items = (itemsRes.data as unknown as Row[]) ?? [];
  const rooms = ((roomsRes.data ?? []) as unknown as { id: string; room_number: string; property: { name: string } }[])
    .map((r) => ({ id: r.id, room_number: r.room_number, property_name: r.property?.name }));
  const all = (countsRes.data ?? []) as { status: string; valuable: boolean; hold_until: string | null }[];
  const stored = all.filter((i) => i.status === "stored");
  const overdue = stored.filter((i) => i.hold_until && i.hold_until < today);

  const paths = items.map((i) => i.photo_path).filter((p): p is string => !!p);
  const signed = paths.length ? (await supabase.storage.from("lost-found").createSignedUrls(paths, 3600)).data ?? [] : [];
  const photo = new Map(signed.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  const formProps = { rooms, properties: properties.map((p) => ({ id: p.id, name: p.name })), nowLocal };

  return (
    <>
      <PageHeader title="Lost & found" description="Items found in rooms and around the property, where they are kept and what happened to them"
        actions={properties.length > 0 && (
          <DialogButton title="Log a found item" description="The item gets a number (LF-0001…). Write it on the tag." label={<><PackagePlus />Log found item</>} variant="accent" size="lg">
            <FoundItemForm {...formProps} />
          </DialogButton>
        )} />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="In storage" value={stored.length} icon={Archive} tone="amber" href="/lost-found" />
        <StatCard label="Valuables stored" value={stored.filter((i) => i.valuable).length} icon={Gem} tone="violet" href="/lost-found" />
        <StatCard label="Past keep-until date" value={overdue.length} icon={TimerOff} tone="rose" href="/lost-found" hint={overdue.length ? "Donate or dispose" : undefined} />
        <StatCard label="Returned to guests" value={all.filter((i) => i.status === "returned").length} icon={PackageCheck} tone="green" href="/lost-found?tab=returned" />
      </div>

      {single ? (
        <p className="mb-4 text-sm"><Link href="/lost-found" className="font-medium text-ocean-700 hover:underline">← Show all items</Link></p>
      ) : (
        <>
          <LinkTabs active={tab} tabs={TABS.map((t) => ({ ...t, href: `/lost-found${t.key === "stored" ? "" : `?tab=${t.key}`}`, count: t.key === "stored" ? stored.length : undefined }))} />
          <FilterBar><SearchFilter placeholder="Search item, LF number, guest or shelf…" /></FilterBar>
        </>
      )}

      {items.length === 0 ? (
        <Card><EmptyState icon={PackageSearch} title={tab === "stored" && !term ? "Nothing in storage" : "No items found"}
          description="When staff find something in a room they log it from their phone, with a photo. It appears here for you to return to the guest." /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((i) => {
            const url = i.photo_path ? photo.get(i.photo_path) : null;
            const late = i.status === "stored" && i.hold_until && i.hold_until < today;
            return (
              <Card key={i.id} className="flex flex-col p-4">
                <div className="flex gap-3">
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={i.description} className="size-20 rounded-xl object-cover ring-1 ring-navy-100" />
                    </a>
                  ) : (
                    <div className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-300 ring-1 ring-navy-100"><PackageSearch className="size-7" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono text-xs font-semibold text-navy-500">{lfCode(i.item_no)}</p>
                      <Badge tone={LF_STATUS[i.status].tone} dot>{LF_STATUS[i.status].label}</Badge>
                    </div>
                    <p className="font-semibold text-navy-950">{i.description}</p>
                    <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
                      <Badge tone="navy">{LF_CATEGORY[i.category]}</Badge>
                      {i.valuable && <Badge tone="violet"><Gem className="size-3" />Valuable</Badge>}
                    </p>
                  </div>
                </div>
                <dl className="mt-3 grid gap-1 text-xs text-navy-600">
                  <div className="flex gap-1.5"><MapPin className="size-3.5 shrink-0 text-navy-400" />
                    {i.room ? `Room ${i.room.room_number}` : "Public area"}{i.found_location ? ` · ${i.found_location}` : ""}{properties.length > 1 ? ` · ${i.property.name}` : ""}
                  </div>
                  <div className="flex gap-1.5"><User className="size-3.5 shrink-0 text-navy-400" />Found {formatDateTime(i.found_at, i.property.timezone)}{i.found_by_name ? ` by ${i.found_by_name}` : ""}</div>
                  {i.status === "stored" && (
                    <div className="flex gap-1.5"><Archive className="size-3.5 shrink-0 text-navy-400" />
                      <span>Stored at <strong>{i.storage_location ?? "—"}</strong>{i.hold_until && <> · keep until <span className={late ? "font-semibold text-rose-600" : undefined}>{formatDate(i.hold_until)}</span></>}</span>
                    </div>
                  )}
                  {i.guest_name && <div className="flex gap-1.5"><HandHeart className="size-3.5 shrink-0 text-navy-400" />Guest: {i.guest_name}{i.guest_contact ? ` · ${i.guest_contact}` : ""}</div>}
                  {i.status === "returned" && (
                    <div className="flex gap-1.5 text-emerald-700"><PackageCheck className="size-3.5 shrink-0" />
                      Returned to {i.returned_to}{i.return_method ? ` · ${LF_RETURN_METHOD[i.return_method]}` : ""}{i.closed_at ? ` · ${formatDateTime(i.closed_at, i.property.timezone)}` : ""}
                    </div>
                  )}
                  {i.status !== "stored" && i.status !== "returned" && i.closed_at && <div className="text-navy-500">{LF_STATUS[i.status].label} on {formatDateTime(i.closed_at, i.property.timezone)}</div>}
                </dl>
                {i.notes && <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-xs whitespace-pre-line text-navy-700">{i.notes}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 border-t border-navy-50 pt-3 [&:not(:empty)]:mt-4">
                  {i.status === "stored" ? (
                    <>
                      <DialogButton title={`Return ${lfCode(i.item_no)}`} description={i.description} label={<><PackageCheck />Return to guest</>} variant="accent" buttonSize="sm" size="sm">
                        <ReturnForm item={i} />
                      </DialogButton>
                      <ActionButton size="sm" variant="secondary" action={setFoundItemStatus.bind(null, i.id, "donated")}
                        confirm={{ title: `Mark ${lfCode(i.item_no)} as donated?`, confirmLabel: "Donated" }}>Donate</ActionButton>
                      <ActionButton size="sm" variant="secondary" action={setFoundItemStatus.bind(null, i.id, "disposed")}
                        confirm={{ title: `Mark ${lfCode(i.item_no)} as disposed?`, confirmLabel: "Disposed" }}>Dispose</ActionButton>
                    </>
                  ) : (
                    <ActionButton size="sm" variant="secondary" action={setFoundItemStatus.bind(null, i.id, "stored")}><RotateCcw />Back to storage</ActionButton>
                  )}
                  <DialogButton title={`Edit ${lfCode(i.item_no)}`} label={<><Pencil />Edit</>} variant="ghost" buttonSize="sm">
                    <FoundItemForm item={i} photoUrl={url} {...formProps} />
                  </DialogButton>
                  <ActionButton size="sm" variant="ghost" aria-label="Delete" action={deleteFoundItem.bind(null, i.id)}
                    confirm={{ title: `Delete ${lfCode(i.item_no)}?`, description: "Use this only for mistakes. Returned, donated and disposed items should be kept as a record.", confirmLabel: "Delete", danger: true }}>
                    <Trash2 />
                  </ActionButton>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
