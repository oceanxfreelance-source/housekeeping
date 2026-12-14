import "server-only";
import { getSubscription } from "@/lib/auth";

/**
 * Subscription enforcement lives here and only here. Application modules call
 * `assertSubscriptionAccess()` for writes; the app layout gates page access.
 */
export async function hasSubscriptionAccess(): Promise<boolean> {
  const sub = await getSubscription();
  return !!sub?.has_access;
}

export class SubscriptionRequiredError extends Error {
  constructor() {
    super("Your subscription is not active. Renew it under Settings → Subscription to continue.");
  }
}

export async function assertSubscriptionAccess() {
  if (!(await hasSubscriptionAccess())) throw new SubscriptionRequiredError();
}
