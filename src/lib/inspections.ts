import type { Tone } from "./constants";

export type InspectionStatus = "passed" | "needs_fix" | "fixed";

export const INSPECTION_STATUS: Record<InspectionStatus, { label: string; tone: Tone; hint: string }> = {
  passed: { label: "Inspected ✓", tone: "green", hint: "Room passed inspection" },
  needs_fix: { label: "Needs fixing", tone: "rose", hint: "Sent back to the room attendant" },
  fixed: { label: "Fixed · re-check", tone: "amber", hint: "Attendant fixed it, ready to inspect again" },
};

export interface TaskInspection {
  id: string;
  task_id: string;
  status: InspectionStatus;
  notes: string | null;
  photo_paths: string[];
  inspector_name: string;
  attendant_name: string | null;
  fixed_at: string | null;
  fixed_by_name: string | null;
  fix_note: string | null;
  fix_photo_path: string | null;
  created_at: string;
}

export const INSPECTION_BUCKET = "inspections";
export const MAX_INSPECTION_PHOTOS = 4;
