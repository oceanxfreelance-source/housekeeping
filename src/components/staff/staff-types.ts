import type { RoomDesignation, SkipReason, RequestCategory, RequestStatus, RoomStatus, StaffRole, TaskPriority, TaskStatus, TaskType } from "@/lib/types";

export type StaffTask = {
  id: string; room_id: string; room_number: string; property_name: string; task_type: TaskType; priority: TaskPriority;
  status: TaskStatus; notes: string | null; scheduled_date: string; started_at: string | null; completed_at: string | null;
  duration_seconds: number | null; assigned_to_me: boolean; dnd: boolean; make_up_requested: boolean;
  skip_reason?: SkipReason | null; skipped_at?: string | null;
};
export type StaffRequest = {
  id: string; room_id: string; room_number: string; property_name: string; category: RequestCategory; details: string | null;
  guest_name: string | null; source: "guest" | "staff" | "owner"; priority: TaskPriority; status: RequestStatus;
  created_at: string; assigned_name: string | null; assigned_to_me: boolean;
};
export type StaffRoom = {
  id: string; property_name: string; room_number: string; room_type: string; status: RoomStatus;
  dnd: boolean; make_up_requested: boolean; vip: boolean; open_requests: number; designation?: RoomDesignation | null;
};
export type StaffHome = {
  member: { name: string; role: StaffRole; active: boolean };
  business: string | null;
  blocked: "inactive" | "subscription" | null;
  rooms?: StaffRoom[];
  tasks?: StaffTask[];
  requests?: StaffRequest[];
};
