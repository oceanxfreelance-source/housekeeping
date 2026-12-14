"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Check, MoonStar, Send, SprayCan } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { requestIcon } from "@/components/requests/request-icon";
import { setGuestFlag, submitGuestRequest } from "@/lib/actions/guest";
import { REQUEST_CATEGORY } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { RequestCategory, RequestStatus } from "@/lib/types";

export type GuestRoomInfo = {
  property_name: string;
  contact_number: string | null;
  room_number: string;
  dnd: boolean;
  make_up_requested: boolean;
  available: boolean;
  requests: { id: string; category: RequestCategory; status: RequestStatus; created_at: string }[];
};

const CHOICES: RequestCategory[] = ["towels", "amenities", "water", "laundry", "maintenance", "other"];

const GUEST_STATUS: Record<RequestStatus, { label: string; cls: string }> = {
  new: { label: "Sent", cls: "bg-navy-100 text-navy-700" },
  acknowledged: { label: "Accepted", cls: "bg-violet-100 text-violet-700" },
  in_progress: { label: "On the way", cls: "bg-sky-100 text-sky-700" },
  completed: { label: "Done", cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { label: "Closed", cls: "bg-navy-100 text-navy-500" },
};

function sinceText(ts: string) {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(ts)) / 60000));
  return mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)} h ago`;
}

export function GuestRoom({ token, info }: { token: string; info: GuestRoomInfo }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [chosen, setChosen] = React.useState<RequestCategory | null>(null);
  const [details, setDetails] = React.useState("");
  const [name, setName] = React.useState("");
  const [now, setNow] = React.useState(false);
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relative times only after hydration
    setNow(true);
  }, []);

  function flag(f: "dnd" | "make_up_room", value: boolean) {
    start(async () => {
      const res = await setGuestFlag(token, f, value);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
      router.refresh();
    });
  }

  function send() {
    if (!chosen) return;
    if (chosen === "other" && !details.trim()) {
      toast.error("Please tell us what you need");
      return;
    }
    start(async () => {
      const res = await submitGuestRequest(token, chosen, details, name);
      if (res.ok) {
        toast.success(res.message);
        setChosen(null);
        setDetails("");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  if (!info.available) {
    return (
      <Shell info={info}>
        <div className="rounded-3xl bg-white p-6 text-center shadow-card ring-1 ring-navy-100">
          <p className="font-semibold text-navy-900">Requests are not available right now</p>
          <p className="mt-1 text-sm text-navy-500">Please contact reception{info.contact_number ? ` on ${info.contact_number}` : ""}.</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell info={info}>
      {chosen ? (
        <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-navy-100">
          <button onClick={() => setChosen(null)} className="mb-4 flex items-center gap-1 text-sm font-medium text-navy-500"><ArrowLeft className="size-4" />Back</button>
          <Choice category={chosen} big />
          <label className="mt-5 block text-sm font-medium text-navy-800" htmlFor="details">{chosen === "other" ? "What do you need?" : "Anything else we should know?"}</label>
          <Textarea id="details" className="mt-1.5" rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)}
            placeholder={chosen === "towels" ? "e.g. 2 bath towels" : chosen === "maintenance" ? "e.g. The AC isn't cooling" : "Optional"} />
          <label className="mt-4 block text-sm font-medium text-navy-800" htmlFor="name">Your name <span className="font-normal text-navy-400">(optional)</span></label>
          <Input id="name" className="mt-1.5" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
          <Button variant="accent" size="lg" className="mt-5 w-full" disabled={pending} onClick={send}>{pending ? <Spinner /> : <Send />}Send request</Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <button disabled={pending} onClick={() => flag("dnd", !info.dnd)}
              className={cn("flex flex-col items-start gap-2 rounded-3xl p-4 text-left shadow-card ring-1 transition active:scale-[0.98]",
                info.dnd ? "bg-indigo-600 text-white ring-indigo-700" : "bg-white text-navy-900 ring-navy-100")}>
              <MoonStar className="size-6" />
              <span className="font-semibold">Do Not Disturb</span>
              <span className={cn("text-xs", info.dnd ? "text-indigo-100" : "text-navy-500")}>{info.dnd ? "On — tap to turn off" : "Off"}</span>
            </button>
            <button disabled={pending} onClick={() => flag("make_up_room", !info.make_up_requested)}
              className={cn("flex flex-col items-start gap-2 rounded-3xl p-4 text-left shadow-card ring-1 transition active:scale-[0.98]",
                info.make_up_requested ? "bg-sky-500 text-white ring-sky-600" : "bg-white text-navy-900 ring-navy-100")}>
              <SprayCan className="size-6" />
              <span className="font-semibold">Clean my room</span>
              <span className={cn("text-xs", info.make_up_requested ? "text-sky-50" : "text-navy-500")}>{info.make_up_requested ? "Requested — tap to cancel" : "Tap to request"}</span>
            </button>
          </div>

          <h2 className="mt-7 mb-3 text-sm font-semibold tracking-wide text-navy-500 uppercase">What can we bring you?</h2>
          <div className="grid grid-cols-2 gap-3">
            {CHOICES.map((c) => (
              <button key={c} onClick={() => setChosen(c)} className="rounded-3xl bg-white p-4 text-left shadow-card ring-1 ring-navy-100 transition active:scale-[0.98]">
                <Choice category={c} />
              </button>
            ))}
          </div>
        </>
      )}

      {info.requests.length > 0 && (
        <div className="mt-7">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-navy-500 uppercase">Your requests</h2>
          <ul className="divide-y divide-navy-50 rounded-3xl bg-white shadow-card ring-1 ring-navy-100">
            {info.requests.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-navy-900">{REQUEST_CATEGORY[r.category].guestLabel}</span>
                  {now && <span className="text-xs text-navy-400">{sinceText(r.created_at)}</span>}
                </span>
                <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", GUEST_STATUS[r.status].cls)}>
                  {r.status === "completed" && <Check className="size-3" />}{GUEST_STATUS[r.status].label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Shell>
  );
}

function Choice({ category, big }: { category: RequestCategory; big?: boolean }) {
  const { icon: Icon, cls } = requestIcon(category);
  return (
    <span className="flex flex-col items-start gap-2.5">
      <span className={cn("flex items-center justify-center rounded-2xl ring-1", big ? "size-14 [&_svg]:size-7" : "size-11 [&_svg]:size-5", cls)}><Icon /></span>
      <span className={cn("font-semibold text-navy-900", big && "text-lg")}>{REQUEST_CATEGORY[category].guestLabel}</span>
    </span>
  );
}

function Shell({ info, children }: { info: GuestRoomInfo; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-navy-950 via-navy-900 to-navy-50 to-[260px]">
      <div className="mx-auto max-w-md px-4 pt-8 pb-12">
        <p className="text-xs font-semibold tracking-[0.2em] text-ocean-300 uppercase">{info.property_name}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Room {info.room_number}</h1>
        <p className="mt-1 mb-6 text-sm text-navy-300">How can we help you today?</p>
        {children}
        <p className="mt-8 text-center text-xs text-navy-400">
          {info.contact_number ? <>Urgent? Call reception on <a className="font-medium text-navy-600 underline" href={`tel:${info.contact_number}`}>{info.contact_number}</a><br /></> : null}
          Powered by OceanX Housekeeping
        </p>
      </div>
    </div>
  );
}
