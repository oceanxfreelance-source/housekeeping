import { Badge } from "./badge";
import { ROOM_STATUS, SKIP_REASON, STAY_STATUS, TASK_PRIORITY, TASK_STATUS, MAINTENANCE_STATUS, SUBSCRIPTION_STATUS, PAYMENT_STATUS } from "@/lib/constants";
import type { RoomStatus, SkipReason, StayStatus, TaskPriority, TaskStatus, MaintenanceStatus, SubscriptionStatus, PaymentStatus } from "@/lib/types";

export const RoomStatusBadge = ({ status }: { status: RoomStatus }) => (
  <Badge tone={ROOM_STATUS[status].tone} dot>{ROOM_STATUS[status].label}</Badge>
);
export const StayStatusBadge = ({ status }: { status: StayStatus }) => (
  <Badge tone={STAY_STATUS[status].tone} dot>{STAY_STATUS[status].label}</Badge>
);
export const TaskStatusBadge = ({ status, skipReason }: { status: TaskStatus; skipReason?: SkipReason | null }) =>
  status === "cancelled" && skipReason ? (
    <Badge tone={SKIP_REASON[skipReason].tone} dot>{SKIP_REASON[skipReason].label}</Badge>
  ) : (
    <Badge tone={TASK_STATUS[status].tone} dot>{TASK_STATUS[status].label}</Badge>
  );
export const PriorityBadge = ({ priority }: { priority: TaskPriority }) =>
  priority === "normal" ? null : <Badge tone={TASK_PRIORITY[priority].tone}>{TASK_PRIORITY[priority].label}</Badge>;
export const MaintenanceBadge = ({ status }: { status: MaintenanceStatus }) => (
  <Badge tone={MAINTENANCE_STATUS[status].tone} dot>{MAINTENANCE_STATUS[status].label}</Badge>
);
export const SubscriptionBadge = ({ status }: { status: SubscriptionStatus }) => (
  <Badge tone={SUBSCRIPTION_STATUS[status].tone} dot>{SUBSCRIPTION_STATUS[status].label}</Badge>
);
export const PaymentBadge = ({ status }: { status: PaymentStatus }) => (
  <Badge tone={PAYMENT_STATUS[status].tone} dot>{PAYMENT_STATUS[status].label}</Badge>
);
