import { notFound } from "next/navigation";
import { CalendarPlus, Play, ShieldOff, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, DescriptionList, Table, Th, Td } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { DialogButton } from "@/components/ui/dialog-button";
import { ActionButton } from "@/components/ui/action-button";
import { PaymentBadge, SubscriptionBadge } from "@/components/ui/status";
import { ActivateForm, ExtendForm, ReviewButtons, SuspendForm } from "@/components/admin/admin-forms";
import { reactivateSubscription } from "@/lib/actions/admin";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { isUuid, pluralize } from "@/lib/utils";
import type { PaymentSubmission, Profile, SubscriptionRecord, SubscriptionStatus } from "@/lib/types";

export const metadata = { title: "Customer" };
const TZ = "Indian/Maldives";

type Detail = {
  profile: Profile;
  subscription: { status: string; effective_status: SubscriptionStatus; billing_cycle: string | null; trial_ends_at: string | null; current_period_start: string | null; current_period_end: string | null; suspended_reason: string | null } | null;
  properties: { id: string; name: string; address: string | null; created_at: string; room_count: number }[];
  payments: PaymentSubmission[];
  history: (SubscriptionRecord & { performed_by: string | null })[];
};

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_user_detail", { p_user_id: id });
  if (error || !data) notFound();
  const d = data as Detail;
  const sub = d.subscription;
  const urls = new Map<string, string>();
  await Promise.all(d.payments.filter((p) => p.receipt_path).map(async (p) => {
    const { data: u } = await supabase.storage.from("payment-receipts").createSignedUrl(p.receipt_path!, 900);
    if (u?.signedUrl) urls.set(p.id, u.signedUrl);
  }));
  const status = sub?.effective_status ?? "pending_payment";

  return (
    <>
      <PageHeader back={<BackLink href="/admin/users">Customers</BackLink>} title={d.profile.full_name || d.profile.email}
        description={`${d.profile.email}${d.profile.company_name ? ` · ${d.profile.company_name}` : ""}`}
        actions={
          <>
            <DialogButton variant="accent" title="Activate subscription" label={<><Play /> Activate</>}><ActivateForm userId={id} /></DialogButton>
            <DialogButton variant="secondary" title="Extend subscription" label={<><CalendarPlus /> Extend</>}><ExtendForm userId={id} /></DialogButton>
            {sub?.status === "suspended"
              ? <ActionButton variant="secondary" action={reactivateSubscription.bind(null, id)}><RotateCcw /> Reactivate</ActionButton>
              : <DialogButton variant="outline-danger" title="Suspend subscription" label={<><ShieldOff /> Suspend</>}><SuspendForm userId={id} /></DialogButton>}
          </>
        } />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Subscription" action={<SubscriptionBadge status={status} />} />
          <CardBody>
            <DescriptionList items={[
              { label: "Stored status", value: sub?.status ?? "none" },
              { label: "Billing period", value: sub?.billing_cycle ?? "—" },
              { label: "Trial ends", value: formatDateTime(sub?.trial_ends_at, TZ) },
              { label: "Current period", value: sub?.current_period_end ? `${formatDate(sub.current_period_start?.slice(0, 10))} – ${formatDate(sub.current_period_end.slice(0, 10))}` : "—" },
              { label: "Suspension reason", value: sub?.suspended_reason },
            ]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Account" />
          <CardBody>
            <DescriptionList className="sm:grid-cols-1" items={[
              { label: "Phone", value: d.profile.phone },
              { label: "Timezone", value: d.profile.timezone },
              { label: "Role", value: d.profile.role },
              { label: "Joined", value: formatDateTime(d.profile.created_at, TZ) },
            ]} />
          </CardBody>
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader title="Properties" description={`${pluralize(d.properties.length, "property", "properties")} · ${pluralize(d.properties.reduce((a, p) => a + p.room_count, 0), "room")}`} />
        {d.properties.length === 0 ? <p className="px-5 py-6 text-sm text-navy-400">No properties yet.</p> : (
          <Table><thead><tr><Th>Name</Th><Th>Address</Th><Th>Rooms</Th><Th>Created</Th></tr></thead>
            <tbody>{d.properties.map((p) => <tr key={p.id}><Td className="font-medium">{p.name}</Td><Td>{p.address ?? "—"}</Td><Td>{p.room_count}</Td><Td>{formatDate(p.created_at.slice(0, 10))}</Td></tr>)}</tbody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Payments" />
        {d.payments.length === 0 ? <p className="px-5 py-6 text-sm text-navy-400">No payments submitted.</p> : (
          <Table><thead><tr><Th>Submitted</Th><Th>Amount</Th><Th>Reference</Th><Th>Paid on</Th><Th>Receipt</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{d.payments.map((p) => (
              <tr key={p.id}>
                <Td>{formatDateTime(p.created_at, TZ)}</Td>
                <Td>{formatMoney(p.amount, p.currency)} <span className="text-xs text-navy-500">{p.billing_cycle}</span></Td>
                <Td className="font-mono text-xs">{p.transfer_reference}{p.notes && <span className="block font-sans text-navy-500">{p.notes}</span>}</Td>
                <Td>{formatDate(p.paid_on)}</Td>
                <Td>{urls.get(p.id) ? <a className="text-ocean-700 hover:underline" target="_blank" rel="noreferrer" href={urls.get(p.id)}>Open</a> : "—"}</Td>
                <Td><PaymentBadge status={p.status} />{p.admin_notes && <span className="block text-xs text-navy-500">{p.admin_notes}</span>}</Td>
                <Td>{p.status === "submitted" && <ReviewButtons paymentId={p.id} label={`${formatMoney(p.amount, p.currency)} · ref ${p.transfer_reference}`} />}</Td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Subscription history" />
        <ul className="divide-y divide-navy-50">
          {d.history.map((h) => (
            <li key={h.id} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:justify-between">
              <span><span className="font-medium capitalize">{h.action.replace(/_/g, " ")}</span>{h.amount != null && ` · ${formatMoney(h.amount)}`}{h.notes && <span className="text-navy-500"> · {h.notes}</span>}
                {h.period_end && <span className="block text-xs text-navy-500">{formatDate(h.period_start?.slice(0, 10))} – {formatDate(h.period_end.slice(0, 10))}</span>}</span>
              <span className="text-xs text-navy-400">{formatDateTime(h.created_at, TZ)}</span>
            </li>
          ))}
          {d.history.length === 0 && <li className="px-5 py-6 text-sm text-navy-400">No history.</li>}
        </ul>
      </Card>
    </>
  );
}
