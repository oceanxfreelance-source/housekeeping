import Link from "next/link";
import { CalendarCheck2, ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-32 -right-32 size-[28rem] rounded-full bg-ocean-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-64 w-full bg-gradient-to-t from-ocean-900/40 to-transparent" />
        <Link href="/" className="relative">
          <Logo dark />
        </Link>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">Every room, every guest, every clean — in one calm place.</h2>
          <ul className="mt-8 space-y-4 text-sm text-navy-200">
            <li className="flex gap-3"><CalendarCheck2 className="size-5 shrink-0 text-ocean-300" /> Arrivals, departures and occupancy across all your properties.</li>
            <li className="flex gap-3"><Sparkles className="size-5 shrink-0 text-ocean-300" /> Housekeeping with real start and finish times.</li>
            <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-ocean-300" /> Your data is private to your account, secured at the database.</li>
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-navy-400">© {new Date().getFullYear()} OceanX. All rights reserved.</p>
      </aside>
      <main className="flex flex-col bg-white px-5 py-8 sm:px-12">
        <Link href="/" className="lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
