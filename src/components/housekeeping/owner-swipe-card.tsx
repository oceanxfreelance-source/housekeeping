"use client";
import { SwipeSkip } from "./swipe-skip";
import { skipCleaning } from "@/lib/actions/housekeeping";

export function OwnerSwipeCard({ taskId, enabled, children }: { taskId: string; enabled: boolean; children: React.ReactNode }) {
  return (
    <SwipeSkip enabled={enabled} onSkip={(reason) => skipCleaning(taskId, reason)}>
      {children}
    </SwipeSkip>
  );
}
