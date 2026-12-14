import type { Metadata } from "next";
import { Check, Landmark } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSubscription, requireProfile, defaultTimezone } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, DescriptionList, Table, Th, Td } from "@/components/ui/misc";
import { PaymentBadge, SubscriptionBadge } from "@/components/ui/status";
import { PaymentForm } from "@/components/settings/payment-form";
import { PLAN_FEATURES } from "@/lib/constants";
import { formatDate, formatDateTime, formatMoney, todayIn } from "@/lib/format";
import type { AppSettings, PaymentSubmission, SubscriptionRecord } from "@/lib/types";

export const metadata: Metadata = { title: "Subscription" };

const ACTIONS: Record<string, string> = {
  trial_started: "Free trial started", payment_submitted: "Payment submitted", payment_verified: "Payment verified", payment_rejected: "Payment rejected",
  activated: "Subscription activated", extended: "Subscription extended", suspended: "Subscription suspended", reactivated: "Subscription reactivated", expired: "Subscription expired",
};

export default async function SubscriptionSettings() {
  await requireProfile();
  const supabase = await createClient();
  const [sub, tz, { data: settings }, { data: payments }, { data: history }] = await Promise.all([
    getSubscription(),
    defaultTimezone(),
    supabase.from("app_settings").select("*").single(),
    supabase.from("payment_submissions").select("*").order("created_at", { ascending: false }),
    supabase.from("subscription_records").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  const s = settings as AppSettings;
  const pays = (payments as PaymentSubmission[]) ?? [];
  const receiptUrls = new Map<string, string>();
  await Promise.all(pays.filter((p) => p.receipt_path).map(async (p) => {
    const { data } = await supabase.storage.from("payment-receipts").createSignedUrl(p.receipt_path!, 600);
    if (data?.signedUrl) receiptUrls.set(p.id, data.signedUrl);
  }));
  const pending = pays.some((p) => p.status === "submitted");
  const status = sub?.effective_status ?? "pending_payment";
  const hasPaymentDetails = s.bank_name || s.account_number || s.payment_instructions;

  return (
    <>
      <Card>
        <CardHeader title={s.plan_name} description="One plan with every feature included" action={<SubscriptionBadge status={status} />} />
        <CardBody>
          {status === "suspended" && <Alert tone="error" className="mb-4" title="Subscription suspended">{sub?.suspended_reason ?? "Please contact OceanX support."}</Alert>}
          {pending && <Alert tone="info" className="mb-4" title="Payment awaiting verification">OceanX is reviewing your payment. Your subscription will be activated as soon as it is verified.</Alert>}
          <DescriptionList items={[
            { label: "Status", value: <SubscriptionBadge status={status} /> },
            { label: "Billing period", value: sub?.billing_cycle ? (sub.billing_cycle === "annual" ? `Annual · ${formatMoney(s.annual_price, s.currency)}` : `Monthly · ${formatMoney(s.monthly_price, s.currency)}`) : "—" },
            { label: status === "trialing" ? "Trial ends" : "Current period", value: status === "trialing" ? formatDateTime(sub?.trial_ends_at, tz) : sub?.current_period_end ? `${formatDate(sub.current_period_start?.slice(0, 10))} – ${formatDate(sub.current_period_end.slice(0, 10))}` : "—" },
            { label: "Renewal date", value: sub?.current_period_end && status === "active" ? formatDate(sub.current_period_end.slice(0, 10)) : "—" },
          ]} />
          <ul className="mt-6 grid gap-2 text-sm text-navy-700 sm:grid-cols-2">
            {PLAN_FEATURES.map((f) => <li key={f} className="flex gap-2"><Check className="size-4 shrink-0 text-ocean-600" />{f}</li>)}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={status === "active" ? "Renew or extend" : "Pay for your subscription"} icon={<Landmark />} description="Pay by bank transfer, then submit the transfer details below." />
        <CardBody>
          <div className="mb-6 rounded-xl bg-navy-50/70 p-4 ring-1 ring-navy-100">
            <p className="text-xs font-semibold tracking-wide text-navy-500 uppercase">Payment instructions</p>
            {hasPaymentDetails ? (
              <>
                <DescriptionList className="mt-3" items={[
                  { label: "Bank", value: s.bank_name },
                  { label: "Account name", value: s.account_name },
                  { label: "Account number", value: s.account_number && <span className="font-mono font-semibold">{s.account_number}</span> },
                  { label: "Amount", value: `${formatMoney(s.monthly_price, s.currency)} monthly or ${formatMoney(s.annual_price, s.currency)} annually` },
                ]} />
                {s.payment_instructions && <p className="mt-4 text-sm whitespace-pre-line text-navy-700">{s.payment_instructions}</p>}
              </>
            ) : <p className="mt-2 text-sm text-navy-600">OceanX has not published bank details yet. Please contact support{s.support_email ? ` at ${s.support_email}` : ""}.</p>}
            {(s.support_email || s.support_phone) && <p className="mt-3 text-xs text-navy-500">Questions? {[s.support_email, s.support_phone].filter(Boolean).join(" · ")}</p>}
          </div>
          <PaymentForm monthly={Number(s.monthly_price)} annual={Number(s.annual_price)} currency={s.currency} today={todayIn(tz)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Payment history" />
        {pays.length === 0 ? <p className="px-5 py-6 text-sm text-navy-400">No payments submitted yet.</p> : (
          <Table>
            <thead><tr><Th>Submitted</Th><Th>Period</Th><Th>Amount</Th><Th>Reference</Th><Th>Status</Th><Th>Receipt</Th></tr></thead>
            <tbody>
              {pays.map((p) => (
                <tr key={p.id}>
                  <Td>{formatDateTime(p.created_at, tz)}</Td>
                  <Td className="capitalize">{p.billing_cycle}</Td>
                  <Td>{formatMoney(p.amount, p.currency)}</Td>
                  <Td className="font-mono text-xs">{p.transfer_reference}</Td>
                  <Td><PaymentBadge status={p.status} />{p.admin_notes && <p className="mt-1 text-xs text-navy-500">{p.admin_notes}</p>}</Td>
                  <Td>{receiptUrls.get(p.id) ? <a href={receiptUrls.get(p.id)} target="_blank" rel="noreferrer" className="text-ocean-700 hover:underline">View</a> : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader title="Subscription history" />
        {((history as SubscriptionRecord[]) ?? []).length === 0 ? <p className="px-5 py-6 text-sm text-navy-400">No history yet.</p> : (
          <ul className="divide-y divide-navy-50">
            {(history as SubscriptionRecord[]).map((h) => (
              <li key={h.id} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:justify-between">
                <span><span className="font-medium">{ACTIONS[h.action] ?? h.action}</span>{h.notes && <span className="text-navy-500"> · {h.notes}</span>}
                  {h.period_end && <span className="block text-xs text-navy-500">Until {formatDate(h.period_end.slice(0, 10))}</span>}</span>
                <span className="text-xs text-navy-400">{formatDateTime(h.created_at, tz)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
