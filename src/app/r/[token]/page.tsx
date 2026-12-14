import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { GuestRoom, type GuestRoomInfo } from "@/components/guest/guest-room";

export const metadata: Metadata = {
  title: "Room service",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function GuestRoomPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("guest_room_info", { p_token: token });
  if (!data) notFound();
  return (
    <>
      <AutoRefresh seconds={20} silent />
      <GuestRoom token={token} info={data as GuestRoomInfo} />
    </>
  );
}
