"use client";
import * as React from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useCloseDialog } from "@/components/ui/dialog-button";
import { activateSubscription, extendSubscription, reviewPayment, saveAppSettings, suspendSubscription } from "@/lib/actions/admin";
import type { AppSettings } from "@/lib/types";

export function ActivateForm({ userId }: { userId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={activateSubscription.bind(null, userId)} onSuccess={close}>
      <p className="mb-4 text-sm text-navy-600">Use this only after confirming payment outside the app. If the subscription is already active, a new period is added after the current one ends.</p>
      <FormField name="cycle" label="Billing period"><Select id="cycle" name="cycle"><option value="monthly">Monthly</option><option value="annual">Annual</option></Select></FormField>
      <FormField name="notes" label="Notes" className="mt-4"><Input id="notes" name="notes" placeholder="e.g. Paid in cash at office" /></FormField>
      <FormActions><SubmitButton variant="accent">Activate</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function ExtendForm({ userId }: { userId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={extendSubscription.bind(null, userId)} onSuccess={close}>
      <FormField name="days" label="Extend by (days)"><Input id="days" name="days" type="number" min={1} max={730} defaultValue={14} /></FormField>
      <FormField name="notes" label="Reason" className="mt-4"><Input id="notes" name="notes" placeholder="e.g. Goodwill extension" /></FormField>
      <FormActions><SubmitButton>Extend</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function SuspendForm({ userId }: { userId: string }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={suspendSubscription.bind(null, userId)} onSuccess={close}>
      <FormField name="reason" label="Reason (shown to the customer)" required><Textarea id="reason" name="reason" rows={3} /></FormField>
      <FormActions><SubmitButton variant="danger">Suspend subscription</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function ReviewButtons({ paymentId, label }: { paymentId: string; label: string }) {
  const [mode, setMode] = React.useState<"approve" | "reject" | null>(null);
  return (
    <>
      <div className="flex gap-1.5">
        <Button size="sm" variant="accent" onClick={() => setMode("approve")}><CheckCircle2 /> Verify</Button>
        <Button size="sm" variant="outline-danger" onClick={() => setMode("reject")}><XCircle /> Reject</Button>
      </div>
      <Dialog open={!!mode} onClose={() => setMode(null)} title={mode === "approve" ? "Verify payment" : "Reject payment"} description={label} size="sm">
        {mode && (
          <ActionForm action={reviewPayment.bind(null, paymentId, mode === "approve")} onSuccess={() => setMode(null)}>
            {mode === "approve" && <p className="mb-4 text-sm text-navy-600">Confirm you have seen this amount arrive in the OceanX account. The customer&apos;s subscription will be activated for the paid period.</p>}
            <FormField name="notes" label={mode === "approve" ? "Internal notes (optional)" : "Reason (shown to the customer)"} required={mode === "reject"}>
              <Textarea id="notes" name="notes" rows={3} />
            </FormField>
            <FormActions>
              <Button variant="secondary" onClick={() => setMode(null)}>Cancel</Button>
              <SubmitButton variant={mode === "approve" ? "accent" : "danger"}>{mode === "approve" ? "Verify & activate" : "Reject payment"}</SubmitButton>
            </FormActions>
          </ActionForm>
        )}
      </Dialog>
    </>
  );
}

export function AppSettingsForm({ s }: { s: AppSettings }) {
  return (
    <ActionForm action={saveAppSettings}>
      <h3 className="text-sm font-semibold">Plan pricing ({s.currency})</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <FormField name="monthly_price" label="Monthly price"><Input id="monthly_price" name="monthly_price" type="number" step="0.01" defaultValue={s.monthly_price} /></FormField>
        <FormField name="annual_price" label="Annual price"><Input id="annual_price" name="annual_price" type="number" step="0.01" defaultValue={s.annual_price} /></FormField>
        <FormField name="trial_days" label="Free trial (days)" hint="0 = no trial for new sign-ups"><Input id="trial_days" name="trial_days" type="number" min={0} max={90} defaultValue={s.trial_days} /></FormField>
      </div>
      <h3 className="mt-8 text-sm font-semibold">Payment instructions shown to customers</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <FormField name="bank_name" label="Bank name"><Input id="bank_name" name="bank_name" defaultValue={s.bank_name ?? ""} placeholder="Bank of Maldives" /></FormField>
        <FormField name="account_name" label="Account name"><Input id="account_name" name="account_name" defaultValue={s.account_name ?? ""} /></FormField>
        <FormField name="account_number" label="Account number"><Input id="account_number" name="account_number" defaultValue={s.account_number ?? ""} /></FormField>
        <FormField name="support_phone" label="Support phone"><Input id="support_phone" name="support_phone" defaultValue={s.support_phone ?? ""} /></FormField>
        <FormField name="support_email" label="Support email" className="sm:col-span-2"><Input id="support_email" name="support_email" type="email" defaultValue={s.support_email ?? ""} /></FormField>
        <FormField name="payment_instructions" label="Additional instructions" className="sm:col-span-2">
          <Textarea id="payment_instructions" name="payment_instructions" rows={4} defaultValue={s.payment_instructions ?? ""} placeholder="e.g. Use your registered email as the transfer remark." />
        </FormField>
      </div>
      <FormActions><SubmitButton>Save settings</SubmitButton></FormActions>
    </ActionForm>
  );
}
