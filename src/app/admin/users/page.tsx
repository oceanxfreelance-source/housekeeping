import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Table, Th, Td, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { SubscriptionBadge } from "@/components/ui/status";
import { formatDate } from "@/lib/format";
import { Users } from "lucide-react";
import type { SubscriptionStatus } from "@/lib/types";

export const metadata = { title: "Customers" };

type Row = { id: string; email: string; full_name: string; company_name: string | null; role: string; created_at: string; property_count: number; room_count: number; effective_status: SubscriptionStatus; billing_cycle: string | null; trial_ends_at: string | null; current_period_end: string | null; pending_payments: number };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q, status } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_list_users", { p_search: q?.slice(0, 80) ?? null });
  let rows = (data as Row[]) ?? [];
  if (status) rows = rows.filter((r) => r.effective_status === status);
  return (
    <>
      <PageHeader title="Customers" description={`${rows.length} account${rows.length === 1 ? "" : "s"}`} />
      <FilterBar>
        <SearchFilter placeholder="Search name, email, business…" />
        <SelectFilter name="status" allLabel="All statuses" options={[{ value: "active", label: "Active" }, { value: "trialing", label: "Free trial" }, { value: "pending_payment", label: "Pending payment" }, { value: "expired", label: "Expired" }, { value: "suspended", label: "Suspended" }]} />
      </FilterBar>
      <Card>
        {rows.length === 0 ? <EmptyState icon={Users} title="No customers found" /> : (
          <Table>
            <thead><tr><Th>Customer</Th><Th>Subscription</Th><Th>Renews / ends</Th><Th>Properties</Th><Th>Rooms</Th><Th>Joined</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-navy-50/40">
                  <Td>
                    <Link href={`/admin/users/${r.id}`} className="font-medium text-navy-950 hover:text-ocean-700">{r.full_name || r.email}</Link>
                    {r.role === "admin" && <Badge tone="navy" className="ml-2">Admin</Badge>}
                    <span className="block text-xs text-navy-500">{r.email}{r.company_name ? ` · ${r.company_name}` : ""}</span>
                  </Td>
                  <Td><span className="flex items-center gap-2"><SubscriptionBadge status={r.effective_status} />{r.pending_payments > 0 && <Badge tone="amber">{r.pending_payments} to verify</Badge>}</span></Td>
                  <Td>{formatDate((r.effective_status === "trialing" ? r.trial_ends_at : r.current_period_end)?.slice(0, 10))}</Td>
                  <Td className="tabular-nums">{r.property_count}</Td>
                  <Td className="tabular-nums">{r.room_count}</Td>
                  <Td>{formatDate(r.created_at.slice(0, 10))}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
