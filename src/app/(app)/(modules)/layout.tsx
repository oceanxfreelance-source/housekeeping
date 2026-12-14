import { Lock } from "lucide-react";
import { getSubscription } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SUBSCRIPTION_STATUS } from "@/lib/constants";

/** Subscription gate for all operational modules (settings remain reachable). */
export default async function ModulesLayout({ children }: { children: React.ReactNode }) {
  const sub = await getSubscription();
  if (sub?.has_access) return children;
  const status = sub?.effective_status ?? "pending_payment";
  return (
    <Card className="mx-auto mt-6 max-w-xl p-8 text-center sm:p-10">
      <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600">
        <Lock className="size-7" />
      </div>
      <h1 className="text-xl font-semibold text-navy-950">Subscription required</h1>
      <p className="mt-2 text-sm text-navy-500">
        Your subscription status is <strong>{SUBSCRIPTION_STATUS[status].label.toLowerCase()}</strong>.
        {status === "pending_payment"
          ? " Once OceanX verifies your payment, every feature unlocks automatically."
          : status === "suspended"
            ? ` ${sub?.suspended_reason ?? ""} Please contact OceanX support.`
            : " Renew your OceanX Housekeeping plan to continue managing your rooms. Your data is safe and waiting for you."}
      </p>
      <ButtonLink href="/settings/subscription" className="mt-6" variant="accent">
        Go to subscription
      </ButtonLink>
    </Card>
  );
}
