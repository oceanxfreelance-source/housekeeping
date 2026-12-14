import Link from "next/link";
import { Building2, CreditCard, Hourglass, ShieldOff, Sparkles, TimerOff, Users, BedDouble } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { ReviewButtons } from "@/components/admin/admin-forms";
import { formatDateTime, formatMoney } from "@/lib/format";

export const metadata = { title: "Overview" };

type Payment = { id: string; user_id: string; email: string; full_name: string; billing_cycle: string; amount: number; currency: string; transfer_reference: string; created_at: string };

export default async function AdminHome() {
  const supabase = await createClient();
  const [{ data: o }, { data: pays }] = await Promise.all([supabase.rpc("admin_overview"), supabase.rpc("admin_list_payments", { p_status: "submitted" })]);
  const s = o as Record<string, number>;
  const pending = (pays as Payment[]) ?? [];
  return (
    <>
      <PageHeader title="OceanX Housekeeping · Admin" description="Customers, subscriptions and payment verification" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Customers" value={s.total_users} icon={Users} hint={`${s.new_users_30d} new in 30 days`} href="/admin/users" />
        <StatCard label="Active subscriptions" value={s.active_subscriptions} icon={Sparkles} tone="green" />
        <StatCard label="On free trial" value={s.trialing} icon={Hourglass} tone="violet" />
        <StatCard label="Payments to verify" value={s.pending_payments} icon={CreditCard} tone="amber" href="/admin/payments" />
        <StatCard label="Expired" value={s.expired} icon={TimerOff} tone="rose" />
        <StatCard label="Suspended" value={s.suspended} icon={ShieldOff} />
        <StatCard label="Properties" value={s.total_properties} icon={Building2} tone="ocean" hint={`${s.total_rooms} rooms`} />
        <StatCard label="Verified revenue" value={formatMoney(s.verified_revenue)} icon={BedDouble} tone="green" hint={`${formatMoney(s.revenue_30d)} last 30 days`} />
      </div>
      <Card className="mt-6">
        <CardHeader title="Payments awaiting verification" action={<Link href="/admin/payments" className="text-sm font-medium text-ocean-700 hover:underline">All payments</Link>} />
        {pending.length === 0 ? <p className="px-5 py-8 text-center text-sm text-navy-400">No payments waiting.</p> : (
          <ul className="divide-y divide-navy-50">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  <Link href={`/admin/users/${p.user_id}`} className="font-medium hover:text-ocean-700">{p.full_name || p.email}</Link>
                  <p className="text-xs text-navy-500">{formatMoney(p.amount, p.currency)} · {p.billing_cycle} · ref {p.transfer_reference} · {formatDateTime(p.created_at, "Indian/Maldives")}</p>
                </div>
                <ReviewButtons paymentId={p.id} label={`${formatMoney(p.amount, p.currency)} from ${p.email} · ref ${p.transfer_reference}`} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
