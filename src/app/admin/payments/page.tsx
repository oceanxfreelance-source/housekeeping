import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Table, Th, Td, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { LinkTabs } from "@/components/ui/tabs";
import { PaymentBadge } from "@/components/ui/status";
import { ReviewButtons } from "@/components/admin/admin-forms";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { CreditCard } from "lucide-react";
import type { PaymentStatus } from "@/lib/types";

export const metadata = { title: "Payments" };

type Row = { id: string; user_id: string; email: string; full_name: string; billing_cycle: string; amount: number; currency: string; transfer_reference: string; paid_on: string; receipt_path: string | null; notes: string | null; status: PaymentStatus; admin_notes: string | null; reviewed_at: string | null; created_at: string };

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "submitted" } = await searchParams;
  const st = ["submitted", "verified", "rejected"].includes(status) ? (status as PaymentStatus) : null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_list_payments", { p_status: st });
  const rows = (data as Row[]) ?? [];
  const urls = new Map<string, string>();
  await Promise.all(rows.filter((p) => p.receipt_path).map(async (p) => {
    const { data: u } = await supabase.storage.from("payment-receipts").createSignedUrl(p.receipt_path!, 900);
    if (u?.signedUrl) urls.set(p.id, u.signedUrl);
  }));
  return (
    <>
      <PageHeader title="Payments" description="Verify bank transfers before activating subscriptions. Never activate without seeing the funds." />
      <LinkTabs active={st ?? "all"} tabs={[
        { key: "submitted", label: "Awaiting verification", href: "/admin/payments" },
        { key: "verified", label: "Verified", href: "/admin/payments?status=verified" },
        { key: "rejected", label: "Rejected", href: "/admin/payments?status=rejected" },
        { key: "all", label: "All", href: "/admin/payments?status=all" },
      ]} />
      <Card>
        {rows.length === 0 ? <EmptyState icon={CreditCard} title="No payments" /> : (
          <Table>
            <thead><tr><Th>Customer</Th><Th>Amount</Th><Th>Reference</Th><Th>Paid on</Th><Th>Submitted</Th><Th>Receipt</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <Td><Link href={`/admin/users/${p.user_id}`} className="font-medium hover:text-ocean-700">{p.full_name || p.email}</Link><span className="block text-xs text-navy-500">{p.email}</span></Td>
                  <Td>{formatMoney(p.amount, p.currency)}<span className="block text-xs text-navy-500 capitalize">{p.billing_cycle}</span></Td>
                  <Td className="font-mono text-xs">{p.transfer_reference}{p.notes && <span className="block font-sans text-navy-500">{p.notes}</span>}</Td>
                  <Td>{formatDate(p.paid_on)}</Td>
                  <Td>{formatDateTime(p.created_at, "Indian/Maldives")}</Td>
                  <Td>{urls.get(p.id) ? <a className="text-ocean-700 hover:underline" target="_blank" rel="noreferrer" href={urls.get(p.id)}>Open</a> : <span className="text-navy-400">None</span>}</Td>
                  <Td><PaymentBadge status={p.status} />{p.admin_notes && <span className="block text-xs text-navy-500">{p.admin_notes}</span>}</Td>
                  <Td>{p.status === "submitted" && <ReviewButtons paymentId={p.id} label={`${formatMoney(p.amount, p.currency)} from ${p.email} · ref ${p.transfer_reference}`} />}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
