import { z } from "zod";
import { ROOM_TYPES } from "@/lib/constants";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Must be ${max} characters or fewer`).optional().transform((v) => (v ? v : null));

const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `Must be ${max} characters or fewer`);

const date = (label: string) =>
  z.string({ error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`);

const uuid = (label: string) => z.uuid({ error: `Select a ${label}` });

const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const timezoneSchema = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "Choose a valid timezone");

export const propertySchema = z.object({
  name: requiredText("Property name", 120),
  address: optionalText(300),
  description: optionalText(2000),
  contact_number: optionalText(40),
  notes: optionalText(2000),
  timezone: timezoneSchema,
  checkin_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a time"),
  checkout_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a time"),
  auto_create_cleaning_task: checkbox,
});

export const roomSchema = z.object({
  property_id: uuid("property"),
  room_number: requiredText("Room number", 20),
  name: optionalText(80),
  room_type: z.string().trim().min(1).max(60).default(ROOM_TYPES[0]),
  description: optionalText(2000),
  capacity: z.coerce.number({ error: "Enter a capacity" }).int().min(1, "At least 1").max(50, "At most 50"),
  notes: optionalText(2000),
  maintenance_notes: optionalText(2000),
  out_of_service: checkbox,
  designation: z
    .enum(["", "standby", "show", "audit", "shutdown"])
    .optional()
    .transform((v) => (v ? v : null)),
});

export const guestSchema = z.object({
  full_name: requiredText("Full name", 120),
  phone: z.string().trim().min(3, "Phone number is required").max(40),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.email("Enter a valid email").nullable()),
  country: optionalText(80),
  vip: checkbox,
  notes: optionalText(2000),
});

export const staySchema = z
  .object({
    room_id: uuid("room"),
    guest_id: uuid("guest"),
    number_of_guests: z.coerce.number().int().min(1, "At least 1 guest").max(50),
    arrival_date: date("Arrival date"),
    expected_checkout_date: date("Expected check-out date"),
    notes: optionalText(2000),
  })
  .refine((v) => v.expected_checkout_date > v.arrival_date, {
    message: "Expected check-out must be after arrival",
    path: ["expected_checkout_date"],
  });

export const taskSchema = z.object({
  room_id: uuid("room"),
  stay_id: z.string().optional().transform((v) => (v ? v : null)).pipe(z.uuid().nullable()),
  task_type: z.enum(["checkout", "back_to_back", "stayover", "pre_arrival", "deep_clean", "standby", "audit", "show", "vacant", "shutdown", "other"]),
  scheduled_date: date("Cleaning date"),
  assigned_to: optionalText(120),
  assigned_user_id: z.string().optional().transform((v) => (v ? v : null)).pipe(z.uuid().nullable()),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  notes: optionalText(2000),
});

export const maintenanceSchema = z.object({
  room_id: uuid("room"),
  title: requiredText("Title", 160),
  description: optionalText(4000),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["open", "in_progress", "resolved"]).default("open"),
  resolution_notes: optionalText(4000),
  take_out_of_service: checkbox,
});

export const profileSchema = z.object({
  full_name: requiredText("Full name", 120),
  phone: optionalText(40),
  company_name: optionalText(120),
  timezone: timezoneSchema,
});

export const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const paymentSchema = z.object({
  billing_cycle: z.enum(["monthly", "annual"]),
  transfer_reference: requiredText("Transfer reference", 120).refine((v) => v.length >= 2, "Too short"),
  paid_on: date("Payment date"),
  notes: optionalText(1000),
});

// ---------------------------------------------------------------------------
// Team: roster, leave, boat passes
// ---------------------------------------------------------------------------
const time = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a time").nullable());

export const shiftSchema = z.object({
  member_id: uuid("team member"),
  shift_date: date("Date"),
  shift: z.enum(["morning", "afternoon", "evening", "night", "split", "off"]),
  start_time: time,
  end_time: time,
  area: optionalText(120),
  notes: optionalText(300),
});

export const leaveSchema = z
  .object({
    leave_type: z.enum(["annual", "sick", "emergency", "off_day", "unpaid", "other"], { error: "Choose a leave type" }),
    start_date: date("First day"),
    end_date: date("Last day"),
    reason: optionalText(500),
  })
  .refine((v) => v.end_date >= v.start_date, { message: "The last day must be on or after the first day", path: ["end_date"] });

export const ownerLeaveSchema = leaveSchema.and(z.object({ member_id: uuid("team member") }));

export const boatPassSchema = z
  .object({
    travel_date: date("Travel date"),
    depart_time: time,
    return_date: z.string().optional().transform((v) => (v ? v : null)).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
    return_time: time,
    destination: requiredText("Destination", 120),
    reason: optionalText(500),
  })
  .refine((v) => !v.return_date || v.return_date >= v.travel_date, { message: "Return must be on or after the travel date", path: ["return_date"] });

export const ownerBoatPassSchema = boatPassSchema.and(z.object({ member_id: uuid("team member") }));

export const memberScheduleSchema = z.object({
  annual_leave_days: z.coerce.number({ error: "Enter a number" }).int().min(0, "At least 0").max(366),
});

// ---------------------------------------------------------------------------
// Lost & found
// ---------------------------------------------------------------------------
const lfCategory = z.enum(["electronics", "jewellery", "money", "documents", "clothing", "bags", "toiletries", "toys", "other"]);
const optionalUuid = z.string().optional().transform((v) => (v ? v : null)).pipe(z.uuid().nullable());

export const foundItemSchema = z.object({
  property_id: optionalUuid,
  room_id: optionalUuid,
  description: requiredText("Description", 300),
  category: lfCategory.default("other"),
  found_location: optionalText(120),
  found_at: z.string().optional().transform((v) => (v ? v : null)).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/).nullable()),
  found_by_name: optionalText(80),
  guest_name: optionalText(120),
  guest_contact: optionalText(160),
  storage_location: optionalText(120),
  valuable: checkbox,
  hold_until: z.string().optional().transform((v) => (v ? v : null)).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  notes: optionalText(1000),
});

export const staffFoundItemSchema = z.object({
  room_id: optionalUuid,
  description: requiredText("Description", 300),
  category: lfCategory.default("other"),
  found_location: optionalText(120),
  storage_location: optionalText(120),
  valuable: checkbox,
  notes: optionalText(1000),
});

export const returnItemSchema = z.object({
  returned_to: requiredText("Returned to", 120),
  return_method: z.enum(["in_person", "courier", "handed_to_staff", "other"]),
  notes: optionalText(1000),
});
