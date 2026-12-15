export type HousekeepingState = "clean" | "dirty" | "in_progress" | "cleaned";
export type StayStatus = "reserved" | "checked_in" | "checked_out" | "cancelled" | "no_show";
export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "normal" | "high" | "urgent";
export type TaskType =
  | "checkout"
  | "back_to_back"
  | "stayover"
  | "pre_arrival"
  | "deep_clean"
  | "standby"
  | "audit"
  | "show"
  | "vacant"
  | "shutdown"
  | "other";
export type SkipReason = "refused" | "dnd";
export type RoomDesignation = "standby" | "show" | "audit" | "shutdown";
export type MaintenanceStatus = "open" | "in_progress" | "resolved";
export type BillingCycle = "monthly" | "annual";
export type PaymentStatus = "submitted" | "verified" | "rejected";
export type SubscriptionStatus = "trialing" | "pending_payment" | "active" | "expired" | "suspended";
export type RequestStatus = "new" | "acknowledged" | "in_progress" | "completed" | "cancelled";
export type RequestCategory = "make_up_room" | "towels" | "amenities" | "water" | "laundry" | "maintenance" | "other";
export type StaffRole = "housekeeping" | "maintenance" | "supervisor";
export type RoomStatus =
  | "available"
  | "occupied"
  | "arrival_today"
  | "departure_today"
  | "cleaning_required"
  | "cleaning_in_progress"
  | "cleaned"
  | "show_villa"
  | "audit_villa"
  | "standby"
  | "shutdown_villa"
  | "maintenance";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  company_name: string | null;
  timezone: string;
  role: "user" | "admin";
  account_type: "owner" | "staff";
  notify_service_requests: boolean;
  default_property_id: string | null;
  notify_arrivals: boolean;
  notify_departures: boolean;
  notify_cleaning_required: boolean;
  notify_pending_tasks: boolean;
  notify_overdue_tasks: boolean;
  notify_cleaning_completed: boolean;
  notification_lead_days: number;
  created_at: string;
}

export interface Property {
  id: string;
  owner_id: string;
  name: string;
  address: string | null;
  description: string | null;
  contact_number: string | null;
  notes: string | null;
  timezone: string;
  checkin_time: string;
  checkout_time: string;
  auto_create_cleaning_task: boolean;
  created_at: string;
  updated_at: string;
}

export interface Room {
  id: string;
  property_id: string;
  room_number: string;
  name: string | null;
  room_type: string;
  description: string | null;
  capacity: number;
  notes: string | null;
  maintenance_notes: string | null;
  out_of_service: boolean;
  designation?: RoomDesignation | null;
  housekeeping_status: HousekeepingState;
  housekeeping_updated_at: string;
  dnd: boolean;
  make_up_requested: boolean;
  flags_updated_at: string | null;
  request_token: string;
  created_at: string;
}

export interface RoomOverview extends Room {
  property_name: string;
  timezone: string;
  local_today: string;
  current_stay_id: string | null;
  current_guest_id: string | null;
  current_guest_name: string | null;
  current_arrival_date: string | null;
  current_expected_checkout: string | null;
  current_checked_in_at: string | null;
  next_stay_id: string | null;
  next_guest_id: string | null;
  next_guest_name: string | null;
  next_arrival_date: string | null;
  next_expected_checkout: string | null;
  status: RoomStatus;
  is_overstay: boolean;
  current_guest_vip: boolean;
  next_guest_vip: boolean;
  open_requests: number;
}

export interface Guest {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  country: string | null;
  vip: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Stay {
  id: string;
  property_id: string;
  room_id: string;
  guest_id: string;
  number_of_guests: number;
  arrival_date: string;
  expected_checkout_date: string;
  checked_in_at: string | null;
  actual_checkout_at: string | null;
  status: StayStatus;
  notes: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface HousekeepingTask {
  id: string;
  property_id: string;
  room_id: string;
  stay_id: string | null;
  task_type: TaskType;
  scheduled_date: string;
  assigned_to: string | null;
  assigned_user_id: string | null;
  priority: TaskPriority;
  notes: string | null;
  status: TaskStatus;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  skip_reason?: SkipReason | null;
  skipped_at?: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface MaintenanceRecord {
  id: string;
  property_id: string;
  room_id: string;
  title: string;
  description: string | null;
  status: MaintenanceStatus;
  priority: TaskPriority;
  reported_at: string;
  resolved_at: string | null;
  resolution_notes: string | null;
}

export interface ActivityEntry {
  id: string;
  property_id: string | null;
  room_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  message: string;
  created_at: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface MySubscription {
  id: string;
  status: SubscriptionStatus;
  effective_status: SubscriptionStatus;
  billing_cycle: BillingCycle | null;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  suspended_reason: string | null;
  has_access: boolean;
}

export interface AppSettings {
  plan_name: string;
  currency: string;
  monthly_price: number;
  annual_price: number;
  trial_days: number;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  payment_instructions: string | null;
  support_email: string | null;
  support_phone: string | null;
}

export interface PaymentSubmission {
  id: string;
  user_id: string;
  billing_cycle: BillingCycle;
  amount: number;
  currency: string;
  transfer_reference: string;
  paid_on: string;
  receipt_path: string | null;
  notes: string | null;
  status: PaymentStatus;
  admin_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface SubscriptionRecord {
  id: string;
  action: string;
  billing_cycle: BillingCycle | null;
  amount: number | null;
  period_start: string | null;
  period_end: string | null;
  notes: string | null;
  created_at: string;
}

export interface DashboardSummary {
  total_properties: number;
  total_rooms: number;
  occupied_rooms: number;
  available_rooms: number;
  maintenance_rooms: number;
  arrivals_today: number;
  arrivals_pending: number;
  departures_today: number;
  departures_pending: number;
  rooms_requiring_cleaning: number;
  cleaning_in_progress: number;
  cleaning_completed_today: number;
  tasks_pending: number;
  tasks_overdue: number;
  tasks_total_today: number;
  vacant_rooms?: number;
  standby_rooms?: number;
  show_rooms?: number;
  audit_rooms?: number;
  shutdown_rooms?: number;
  refused_today?: number;
  dnd_skipped_today?: number;
  status_breakdown: Partial<Record<RoomStatus, number>>;
}

export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  redirectTo?: string;
  data?: unknown;
};

export interface TeamMember {
  id: string;
  owner_id: string;
  user_id: string;
  display_name: string;
  role: StaffRole;
  phone: string | null;
  active: boolean;
  off_days?: number[];
  annual_leave_days?: number;
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  property_id: string;
  room_id: string;
  category: RequestCategory;
  details: string | null;
  guest_name: string | null;
  source: "guest" | "staff" | "owner";
  priority: TaskPriority;
  status: RequestStatus;
  assigned_user_id: string | null;
  assigned_name: string | null;
  resolution_notes: string | null;
  created_at: string;
  acknowledged_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  response_seconds: number | null;
  completion_seconds: number | null;
}

export type TeamRequestStatus = "pending" | "approved" | "rejected" | "cancelled";
export type LeaveType = "annual" | "sick" | "emergency" | "off_day" | "unpaid" | "other";
export type ShiftType = "morning" | "afternoon" | "evening" | "night" | "split" | "off";

export interface LeaveRequest {
  id: string;
  member_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string | null;
  status: TeamRequestStatus;
  requested_by: "owner" | "staff";
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface BoatPass {
  id: string;
  member_id: string;
  pass_code: string;
  travel_date: string;
  depart_time: string | null;
  return_date: string | null;
  return_time: string | null;
  destination: string;
  reason: string | null;
  status: TeamRequestStatus;
  requested_by: "owner" | "staff";
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface RosterShift {
  id: string;
  member_id: string;
  shift_date: string;
  shift: ShiftType;
  start_time: string | null;
  end_time: string | null;
  area: string | null;
  notes: string | null;
}
