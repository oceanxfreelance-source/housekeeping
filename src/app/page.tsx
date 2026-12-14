import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { BarChart3, BedDouble, Bell, CalendarDays, Check, Laptop, ShieldCheck, Smartphone, SprayCan, Timer, Users } from "lucide-react";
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

async function getPricing() {
  const fallback = { currency: "MVR", monthly: 99, annual: 990, trialDays: 14 };
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("public_pricing");
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return fallback;
    return { currency: row.currency, monthly: Number(row.monthly_price), annual: Number(row.annual_price), trialDays: Number(row.trial_days) };
  } catch {
    return fallback;
  }
}

export default async function Landing() {
  const [user, price] = await Promise.all([getUser(), getPricing()]);
  const saving = price.monthly * 12 - price.annual;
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
          {price.trialDays > 0 && !user && (
            <p className="mt-4 text-sm text-navy-400">{price.trialDays}-day free trial · no card needed · sample data to explore instantly</p>
          )}
        </div>
        <div className="relative mx-auto max-w-5xl px-5 pb-8">
          <div className="overflow-hidden rounded-2xl bg-navy-950 p-1.5 shadow-2xl ring-1 ring-navy-900/10 sm:rounded-3xl sm:p-2">
            <div className="flex gap-1.5 px-3 py-2"><span className="size-2.5 rounded-full bg-rose-400/80" /><span className="size-2.5 rounded-full bg-amber-400/80" /><span className="size-2.5 rounded-full bg-emerald-400/80" /></div>
            <Image src="/preview/dashboard.jpg" alt="OceanX Housekeeping dashboard showing room occupancy, arrivals, departures and cleaning progress" width={2560} height={1600} priority className="w-full rounded-xl sm:rounded-2xl" sizes="(min-width: 1024px) 1000px, 100vw" />
          </div>
          <div className="absolute -right-2 -bottom-6 hidden w-44 overflow-hidden rounded-[1.75rem] bg-navy-950 p-1.5 shadow-2xl ring-1 ring-navy-900/10 md:block lg:-right-10 lg:w-52">
            <Image src="/preview/mobile.jpg" alt="OceanX Housekeeping rooms screen on an Android phone" width={1080} height={2200} className="rounded-[1.4rem]" sizes="208px" />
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
            <p className="mt-3 text-navy-300">No tiers, no add-ons.{price.trialDays > 0 ? ` Start with a ${price.trialDays}-day free trial.` : ""}</p>
          </div>
          <div className="mx-auto mt-12 grid max-w-3xl gap-5 sm:grid-cols-2">
            {[
              { label: "Monthly", price: formatMoney(price.monthly, price.currency), per: "/ month", note: "Billed monthly" },
              { label: "Annual", price: formatMoney(price.annual, price.currency), per: "/ year", note: saving > 0 ? `Save ${formatMoney(saving, price.currency)} a year` : "Billed yearly", featured: true },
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

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-navy-950">Install it on your phone and computer</h2>
            <p className="mt-3 text-navy-500">OceanX Housekeeping installs like a native app. Your team can use it at the front desk and on the floor, and it stays in sync everywhere.</p>
            <div className="mt-8 space-y-4">
              {[
                { icon: Smartphone, title: "Android", text: "Open the site in Chrome, then tap Install app in the menu. It opens full-screen from your home screen." },
                { icon: Laptop, title: "Windows, Mac & ChromeOS", text: "In Chrome or Edge, click the install icon in the address bar. It runs in its own window." },
              ].map((x) => (
                <div key={x.title} className="flex gap-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600"><x.icon className="size-5" /></div>
                  <div>
                    <p className="font-semibold text-navy-900">{x.title}</p>
                    <p className="text-sm text-navy-500">{x.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl bg-navy-950 p-1.5 shadow-xl">
            <Image src="/preview/rooms.jpg" alt="Rooms screen with live status for every room" width={2560} height={1600} className="w-full rounded-xl" sizes="(min-width: 1024px) 560px, 100vw" />
          </div>
        </div>
      </section>

      <footer className="border-t border-navy-100">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-10 text-sm text-navy-400 sm:flex-row">
          <Logo compact />
          <p className="text-center">© {new Date().getFullYear()} OceanX. OceanX Housekeeping is owned and developed by OceanX.</p>
          <div className="flex gap-4">
            <Link href="/terms" className="hover:text-navy-700">Terms</Link>
            <Link href="/privacy" className="hover:text-navy-700">Privacy</Link>
            <Link href="/login" className="hover:text-navy-700">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
