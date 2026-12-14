import type { Metadata } from "next";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProperties } from "@/lib/auth";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { FilterBar, SelectFilter } from "@/components/ui/filters";
import { PrintButton } from "@/components/rooms/print-button";
import { Logo } from "@/components/brand/logo";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Room QR codes" };

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

type Row = { id: string; room_number: string; name: string | null; request_token: string; property_id: string; property: { name: string } };

export default async function RoomQrPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [props, origin] = await Promise.all([getProperties(), siteOrigin()]);
  const supabase = await createClient();
  let q = supabase.from("rooms")
    .select("id,room_number,name,request_token,property_id,property:properties!rooms_property_id_owner_id_fkey(name)")
    .order("room_number");
  if (isUuid(sp.room)) q = q.eq("id", sp.room);
  else if (isUuid(sp.property)) q = q.eq("property_id", sp.property);
  const { data } = await q;
  const rooms = ((data as unknown as Row[]) ?? []).sort(
    (a, b) => a.property.name.localeCompare(b.property.name) || a.room_number.localeCompare(b.room_number, undefined, { numeric: true }),
  );
  const codes = await Promise.all(
    rooms.map(async (r) => {
      const url = `${origin}/r/${r.request_token}`;
      const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0b1b33", light: "#ffffff" } });
      return { ...r, url, svg };
    }),
  );

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          back={<BackLink href={isUuid(sp.room) ? `/rooms/${sp.room}` : "/rooms"}>{isUuid(sp.room) ? "Room" : "Rooms"}</BackLink>}
          title="Room QR codes"
          description="Print one for each room. Guests scan it with their phone camera — no app or login needed."
          actions={codes.length > 0 && <PrintButton label={codes.length === 1 ? "Print" : `Print ${codes.length} codes`} />}
        />
        {props.length > 1 && !sp.room && (
          <FilterBar>
            <SelectFilter name="property" allLabel="All properties" options={props.map((p) => ({ value: p.id, label: p.name }))} />
          </FilterBar>
        )}
      </div>
      {codes.length === 0 ? (
        <Card>
          <EmptyState icon={QrCode} title="No rooms yet" description="Add rooms first, then print their QR codes here." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-6">
          {codes.map((c) => (
            <div key={c.id} className="flex break-inside-avoid flex-col items-center rounded-3xl bg-white p-6 text-center shadow-card ring-1 ring-navy-100 print:shadow-none print:ring-navy-300">
              <p className="text-xs font-semibold tracking-[0.18em] text-ocean-700 uppercase">{c.property.name}</p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-navy-950">Room {c.room_number}</p>
              <div className="my-5 size-48 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: c.svg }} />
              <p className="text-base font-semibold text-navy-900">Need anything?</p>
              <p className="mt-0.5 max-w-60 text-sm text-navy-500">Scan to request towels, cleaning or a repair, or to set Do Not Disturb.</p>
              <div className="mt-4 opacity-70">
                <Logo compact />
              </div>
              <a href={c.url} target="_blank" rel="noreferrer" data-room={c.room_number} className="mt-3 text-xs font-medium text-ocean-700 hover:underline print:hidden">
                Preview guest page ↗
              </a>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
