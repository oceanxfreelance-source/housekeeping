import type { RoomStatus, StayStatus, TaskPriority, TaskStatus, TaskType, SkipReason, RoomDesignation, MaintenanceStatus, SubscriptionStatus, PaymentStatus, RequestStatus, RequestCategory, StaffRole } from "./types";

export type Tone = "green" | "blue" | "violet" | "amber" | "rose" | "sky" | "teal" | "slate" | "navy" | "orange";

export const ROOM_STATUS: Record<RoomStatus, { label: string; tone: Tone; description: string }> = {
  available: { label: "Vacant clean", tone: "green", description: "Empty, clean and ready for guests" },
  occupied: { label: "Occupied", tone: "blue", description: "Guest currently checked in" },
  arrival_today: { label: "Arrival Today", tone: "violet", description: "Guest expected to arrive today" },
  departure_today: { label: "Departure Today", tone: "amber", description: "Guest due to check out" },
  cleaning_required: { label: "Cleaning Required", tone: "rose", description: "Needs cleaning before next guest" },
  cleaning_in_progress: { label: "Cleaning In Progress", tone: "sky", description: "Housekeeping is cleaning now" },
  cleaned: { label: "Cleaned", tone: "teal", description: "Cleaned today and ready" },
  show_villa: { label: "Show villa", tone: "orange", description: "Kept ready for showing to guests" },
  audit_villa: { label: "Audit villa", tone: "navy", description: "Set aside for inspection or audit" },
  standby: { label: "Standby (STB)", tone: "violet", description: "Ready and held on standby" },
  shutdown_villa: { label: "Shutdown villa", tone: "slate", description: "Closed off, not in use" },
  maintenance: { label: "Out of order", tone: "slate", description: "Out of order (OOO), not for sale" },
};

export const ROOM_STATUS_ORDER: RoomStatus[] = [
  "available", "occupied", "arrival_today", "departure_today",
  "cleaning_required", "cleaning_in_progress", "cleaned", "standby", "show_villa", "audit_villa", "shutdown_villa", "maintenance",
];

export const STAY_STATUS: Record<StayStatus, { label: string; tone: Tone }> = {
  reserved: { label: "Reserved", tone: "violet" },
  checked_in: { label: "Checked in", tone: "blue" },
  checked_out: { label: "Checked out", tone: "slate" },
  cancelled: { label: "Cancelled", tone: "rose" },
  no_show: { label: "No-show", tone: "orange" },
};

export const TASK_STATUS: Record<TaskStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "amber" },
  in_progress: { label: "In progress", tone: "sky" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

export const TASK_PRIORITY: Record<TaskPriority, { label: string; tone: Tone }> = {
  low: { label: "Low", tone: "slate" },
  normal: { label: "Normal", tone: "navy" },
  high: { label: "High", tone: "orange" },
  urgent: { label: "Urgent", tone: "rose" },
};

export const TASK_TYPE: Record<TaskType, string> = {
  checkout: "Departure",
  back_to_back: "Back to back (BTB)",
  stayover: "Occupied",
  pre_arrival: "Arrival",
  deep_clean: "Deep clean",
  standby: "Standby (STB)",
  audit: "Audit villa",
  show: "Show villa",
  vacant: "Vacant",
  shutdown: "Shutdown",
  other: "Other",
};

export const TASK_TYPES = Object.keys(TASK_TYPE) as TaskType[];

export const SKIP_REASON: Record<SkipReason, { label: string; tone: Tone; description: string }> = {
  refused: { label: "Refused", tone: "rose", description: "Guest refused service" },
  dnd: { label: "DND", tone: "violet", description: "Do Not Disturb, service skipped" },
};

export const ROOM_DESIGNATION: Record<RoomDesignation, { label: string; description: string }> = {
  standby: { label: "Standby (STB)", description: "Ready and held on standby" },
  show: { label: "Show villa", description: "Kept ready for showing to guests" },
  audit: { label: "Audit villa", description: "Set aside for inspection or audit" },
  shutdown: { label: "Shutdown villa", description: "Closed off, not in use and not counted as vacant" },
};

export const MAINTENANCE_STATUS: Record<MaintenanceStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "rose" },
  in_progress: { label: "In progress", tone: "amber" },
  resolved: { label: "Resolved", tone: "green" },
};

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, { label: string; tone: Tone }> = {
  trialing: { label: "Free trial", tone: "violet" },
  pending_payment: { label: "Pending payment", tone: "amber" },
  active: { label: "Active", tone: "green" },
  expired: { label: "Expired", tone: "rose" },
  suspended: { label: "Suspended", tone: "slate" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  submitted: { label: "Awaiting verification", tone: "amber" },
  verified: { label: "Verified", tone: "green" },
  rejected: { label: "Rejected", tone: "rose" },
};

export const ROOM_TYPES = ["Standard", "Deluxe", "Suite", "Family", "Twin", "Double", "Single", "Villa", "Studio", "Dormitory"];

export const TIMEZONES = [
  "Indian/Maldives", "Asia/Colombo", "Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Bangkok",
  "Asia/Kuala_Lumpur", "Asia/Jakarta", "Asia/Tokyo", "Asia/Shanghai", "Australia/Sydney", "Europe/London",
  "Europe/Paris", "Europe/Berlin", "Europe/Istanbul", "Africa/Nairobi", "America/New_York", "America/Los_Angeles", "UTC",
];

export const PLAN_FEATURES = [
  "Unlimited properties and rooms",
  "Guest records, stays and history",
  "Housekeeping tasks with live timing",
  "Calendar with arrivals, departures and cleaning",
  "Reports with PDF and CSV export",
  "In-app notifications and reminders",
];

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "rose" },
  acknowledged: { label: "Accepted", tone: "violet" },
  in_progress: { label: "In progress", tone: "sky" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

export const REQUEST_CATEGORY: Record<RequestCategory, { label: string; guestLabel: string }> = {
  make_up_room: { label: "Make up room", guestLabel: "Clean my room" },
  towels: { label: "Fresh towels", guestLabel: "Fresh towels" },
  amenities: { label: "Toiletries & amenities", guestLabel: "Toiletries" },
  water: { label: "Drinking water", guestLabel: "Drinking water" },
  laundry: { label: "Laundry pickup", guestLabel: "Laundry pickup" },
  maintenance: { label: "Maintenance", guestLabel: "Something's broken" },
  other: { label: "Other", guestLabel: "Something else" },
};

export const REQUEST_CATEGORIES = Object.keys(REQUEST_CATEGORY) as RequestCategory[];

export const STAFF_ROLE: Record<StaffRole, { label: string; description: string }> = {
  housekeeping: { label: "Housekeeping", description: "Cleans rooms and handles guest requests" },
  maintenance: { label: "Maintenance", description: "Fixes issues and handles maintenance requests" },
  supervisor: { label: "Supervisor", description: "Oversees the team; can handle any task or request" },
};
