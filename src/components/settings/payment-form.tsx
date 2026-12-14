"use client";
import * as React from "react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Input, Textarea } from "@/components/ui/input";
import { submitPayment } from "@/lib/actions/settings";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PaymentForm({ monthly, annual, currency, today }: { monthly: number; annual: number; currency: string; today: string }) {
  const [cycle, setCycle] = React.useState<"monthly" | "annual">("annual");
  return (
    <ActionForm action={submitPayment} resetOnSuccess>
      <input type="hidden" name="billing_cycle" value={cycle} />
      <p className="mb-2 text-sm font-medium text-navy-800">Billing period</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          { k: "monthly", label: "Monthly", price: monthly, note: "per month" },
          { k: "annual", label: "Annual", price: annual, note: `per year · save ${formatMoney(monthly * 12 - annual, currency)}` },
        ] as const).map((o) => (
          <button type="button" key={o.k} onClick={() => setCycle(o.k)}
            className={cn("rounded-xl p-4 text-left ring-1 transition", cycle === o.k ? "bg-ocean-50 ring-2 ring-ocean-500" : "ring-navy-200 hover:bg-navy-50")}>
            <p className="text-sm font-semibold">{o.label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight">{formatMoney(o.price, currency)}</p>
            <p className="text-xs text-navy-500">{o.note}</p>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <FormField name="transfer_reference" label="Transfer reference" required hint="As shown on your bank transfer">
          <Input id="transfer_reference" name="transfer_reference" placeholder="e.g. BLAZ123456789" />
        </FormField>
        <FormField name="paid_on" label="Payment date" required>
          <Input id="paid_on" name="paid_on" type="date" max={today} defaultValue={today} />
        </FormField>
        <FormField name="receipt" label="Transfer receipt" hint="PNG, JPG, WEBP or PDF · max 5 MB" className="sm:col-span-2">
          <Input id="receipt" name="receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
            className="h-auto py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-navy-800" />
        </FormField>
        <FormField name="notes" label="Notes" className="sm:col-span-2"><Textarea id="notes" name="notes" rows={2} placeholder="Anything OceanX should know" /></FormField>
      </div>
      <FormActions><SubmitButton variant="accent">Submit payment for verification</SubmitButton></FormActions>
    </ActionForm>
  );
}
