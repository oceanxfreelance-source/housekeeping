import type { InspectionStatus } from "@/lib/inspections";
import type { RoomDesignation, SkipReason, RequestCategory, RequestStatus, RoomStatus, StaffRole, TaskPriority, TaskStatus, TaskType } from "@/lib/types";

export type StaffTask = {
  id: string; room_id: string; room_number: string; property_name: string; task_type: TaskType; priority: TaskPriority;
  status: TaskStatus; notes: string | null; scheduled_date: string; started_at: string | null; completed_at: string | null;
  duration_seconds: number | null; assigned_to_me: boolean; dnd: boolean; make_up_requested: boolean;
  skip_reason?: SkipReason | null; skipped_at?: string | null;
  guest_name?: string | null; arriving_guest_name?: string | null; inspection?: InspectionStatus | null;
};
export type StaffRequest = {
  id: string; room_id: string; room_number: string; property_name: string; category: RequestCategory; details: string | null;
  guest_name: string | null; source: "guest" | "staff" | "owner"; priority: TaskPriority; status: RequestStatus;
  created_at: string; assigned_name: string | null; assigned_to_me: boolean;
};
export type StaffRoom = {
  id: string; property_name: string; room_number: string; room_type: string; status: RoomStatus;
  dnd: boolean; make_up_requested: boolean; vip: boolean; open_requests: number; designation?: RoomDesignation | null;
  guest_name?: string | null; arriving_guest_name?: string | null;
};
/** A room that failed inspection and was sent to me to fix. */
export type StaffFollowUp = {
  id: string; task_id: string; room_number: string; property_name: string; notes: string | null;
  photo_paths: string[]; inspector_name: string; created_at: string; task_type: TaskType;
};
/** Supervisor: a finished cleaning and its latest inspection. */
export type StaffInspectItem = {
  task_id: string; room_number: string; property_name: string; task_type: TaskType; completed_at: string;
  duration_seconds: number | null; cleaned_by: string | null; guest_name: string | null; arriving_guest_name: string | null;
  inspection: {
    id: string; status: InspectionStatus; notes: string | null; photo_paths: string[]; inspector_name: string; created_at: string;
    fixed_at: string | null; fixed_by_name: string | null; fix_note: string | null; fix_photo_path: string | null;
  } | null;
};
export type StaffHome = {
  member: { name: string; role: StaffRole; active: boolean };
  business: string | null;
  blocked: "inactive" | "subscription" | null;
  rooms?: StaffRoom[];
  tasks?: StaffTask[];
  requests?: StaffRequest[];
  follow_ups?: StaffFollowUp[];
  inspections?: StaffInspectItem[] | null;
};
