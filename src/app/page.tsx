import Link from "next/link";
import { BarChart3, BedDouble, Bell, CalendarDays, Check, ShieldCheck, SprayCan, Timer, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { PLAN_FEATURES } from "@/lib/constants";
import { getUser } from "@/lib/auth";

const FEATURES = [
  { icon: BedDouble, title: "Live room status", text: "Available, occupied, arriving, departing, cleaning or under maintenance — always accurate, always in your property's timezone." },
  { icon: Users, title: "Guests & stays", text: "Arrival, check-in, expected and actual check-out kept separately, with complete guest history that is never lost." },
  { icon: SprayCan, title: "Housekeeping that times itself", text: "Start and finish cleaning with one tap. Real timestamps, automatic durations and a full cleaning history per room." },
  { icon: CalendarDays, title: "Visual calendar", text: "Daily, weekly and monthly views of arrivals, departures and cleaning schedules, colour-coded and clickable." },
  { icon: Bell, title: "Smart reminders", text: "Upcoming arrivals, departures, overdue cleaning and completed rooms — only the notifications that matter." },
  { icon: BarChart3, title: "Reports & exports", text: "Occupancy, arrivals, departures and cleaning performance with charts plus PDF and CSV export." },
];

export default async function Landing() {
  const user = await getUser();
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-20 border-b border-navy-100/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="flex items-center gap-2">
            <a href="#pricing" className="hidden px-3 text-sm font-medium text-navy-600 hover:text-navy-900 sm:block">Pricing</a>
            {user ? (
              <ButtonLink href="/dashboard">Open app</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login" variant="ghost">Sign in</ButtonLink>
                <ButtonLink href="/register">Start free trial</ButtonLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-x-0 -top-40 -z-10 h-[36rem] bg-[radial-gradient(ellipse_at_top,var(--color-ocean-100),transparent_65%)]" />
        <div className="mx-auto max-w-6xl px-5 pt-20 pb-16 text-center sm:pt-28">
          <span className="inline-flex items-center gap-2 rounded-full bg-ocean-50 px-3 py-1 text-xs font-semibold text-ocean-700 ring-1 ring-ocean-100">
            <Timer className="size-3.5" /> Built for guesthouses, villas and serviced rooms
          </span>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl leading-[1.08] font-semibold tracking-tight text-navy-950 sm:text-6xl">
            Room occupancy and housekeeping, <span className="text-ocean-600">beautifully managed.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-navy-500">
            OceanX Housekeeping keeps every room, guest and cleaning task in one calm, reliable place — across all of your properties.
          </p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href={user ? "/dashboard" : "/register"} size="lg" variant="accent">{user ? "Go to dashboard" : "Start your free trial"}</ButtonLink>
            <ButtonLink href="#features" size="lg" variant="secondary">See features</ButtonLink>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl bg-white p-6 shadow-card ring-1 ring-navy-100">
              <div className="flex size-10 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"><f.icon className="size-5" /></div>
              <h3 className="mt-4 font-semibold text-navy-900">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-500">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="bg-navy-950 py-20 text-white">
        <div className="mx-auto max-w-6xl px-5">
          <div className="text-center">
            <h2 className="text-3xl font-semibold tracking-tight">One plan. Everything included.</h2>
            <p className="mt-3 text-navy-300">No tiers, no add-ons. Start with a free trial.</p>
          </div>
          <div className="mx-auto mt-12 grid max-w-3xl gap-5 sm:grid-cols-2">
            {[
              { label: "Monthly", price: "MVR 149", per: "/ month", note: "Billed monthly" },
              { label: "Annual", price: "MVR 1,490", per: "/ year", note: "Two months free", featured: true },
            ].map((p) => (
              <div key={p.label} className={`rounded-2xl p-7 ring-1 ${p.featured ? "bg-white text-navy-900 ring-white" : "bg-white/5 ring-white/10"}`}>
                <p className={`text-sm font-semibold ${p.featured ? "text-ocean-600" : "text-ocean-300"}`}>OceanX Housekeeping · {p.label}</p>
                <p className="mt-3 text-4xl font-semibold tracking-tight">{p.price}<span className={`text-base font-normal ${p.featured ? "text-navy-400" : "text-navy-300"}`}> {p.per}</span></p>
                <p className={`mt-1 text-sm ${p.featured ? "text-navy-500" : "text-navy-300"}`}>{p.note}</p>
                <ul className="mt-6 space-y-2.5 text-sm">
                  {PLAN_FEATURES.map((f) => (
                    <li key={f} className="flex gap-2"><Check className={`size-4 shrink-0 ${p.featured ? "text-ocean-600" : "text-ocean-300"}`} /> {f}</li>
                  ))}
                </ul>
                <ButtonLink href="/register" className="mt-7 w-full" variant={p.featured ? "accent" : "secondary"}>Get started</ButtonLink>
              </div>
            ))}
          </div>
          <p className="mt-8 flex items-center justify-center gap-2 text-sm text-navy-300"><ShieldCheck className="size-4" /> Pay by bank transfer — your subscription is activated once OceanX verifies the payment.</p>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-10 text-sm text-navy-400 sm:flex-row">
        <Logo compact />
        <p>© {new Date().getFullYear()} OceanX. OceanX Housekeeping is owned and developed by OceanX.</p>
        <Link href="/login" className="hover:text-navy-700">Sign in</Link>
      </footer>
    </div>
  );
}
