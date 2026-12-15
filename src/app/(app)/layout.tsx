import { daysUntil } from "@/lib/format";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireProfile, getSubscription } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Notification } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  // Staff accounts use the separate staff app and never see owner modules.
  if (profile.account_type === "staff") redirect("/staff");
  const supabase = await createClient();
  // Time-based reminders (throttled in the database to once every 10 minutes) run
  // alongside the page data instead of before it.
  const [, sub, unreadRes, recentRes, reqRes, leaveRes, boatRes] = await Promise.all([
    supabase.rpc("generate_notifications", { p_force: false }),
    getSubscription(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(8),
    supabase.from("service_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("boat_passes").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  let banner: React.ReactNode = null;
  if (sub) {
    const days = daysUntil;
    if (sub.effective_status === "trialing" && days(sub.trial_ends_at) <= 7) {
      banner = <Banner tone="violet">Your free trial ends in {days(sub.trial_ends_at)} day{days(sub.trial_ends_at) === 1 ? "" : "s"}.</Banner>;
    } else if (sub.effective_status === "active" && days(sub.current_period_end) <= 5) {
      banner = <Banner tone="amber">Your subscription renews in {days(sub.current_period_end)} day{days(sub.current_period_end) === 1 ? "" : "s"}. Submit your payment to avoid interruption.</Banner>;
    } else if (!sub.has_access) {
      banner = (
        <Banner tone="rose">
          {sub.effective_status === "pending_payment"
            ? "Your payment is awaiting verification by OceanX."
            : sub.effective_status === "suspended"
              ? "Your subscription is suspended."
              : "Your subscription has expired."}
        </Banner>
      );
    }
  }

  return (
    <AppShell
      user={{ name: profile.full_name, email: profile.email, isAdmin: profile.role === "admin", company: profile.company_name, openRequests: reqRes.count ?? 0, teamPending: (leaveRes.count ?? 0) + (boatRes.count ?? 0) }}
      unread={unreadRes.count ?? 0}
      recent={(recentRes.data as Notification[]) ?? []}
      banner={banner}
    >
      {children}
    </AppShell>
  );
}

function Banner({ tone, children }: { tone: "violet" | "amber" | "rose"; children: React.ReactNode }) {
  const cls = { violet: "bg-violet-600", amber: "bg-amber-500", rose: "bg-rose-600" }[tone];
  return (
    <div className={`${cls} px-4 py-2 text-center text-sm text-white sm:px-6`}>
      {children}{" "}
      <Link href="/settings/subscription" className="font-semibold underline underline-offset-2">Manage subscription</Link>
    </div>
  );
}
