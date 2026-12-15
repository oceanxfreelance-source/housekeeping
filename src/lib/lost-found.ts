import type { Tone } from "./constants";

export type LfCategory = "electronics" | "jewellery" | "money" | "documents" | "clothing" | "bags" | "toiletries" | "toys" | "other";
export type LfStatus = "stored" | "returned" | "donated" | "disposed";
export type LfReturnMethod = "in_person" | "courier" | "handed_to_staff" | "other";

export const LF_CATEGORY: Record<LfCategory, string> = {
  electronics: "Electronics",
  jewellery: "Jewellery & watches",
  money: "Money & cards",
  documents: "Passport & documents",
  clothing: "Clothing & shoes",
  bags: "Bags & wallets",
  toiletries: "Toiletries & cosmetics",
  toys: "Toys",
  other: "Other",
};
export const LF_CATEGORIES = Object.keys(LF_CATEGORY) as LfCategory[];

export const LF_STATUS: Record<LfStatus, { label: string; tone: Tone }> = {
  stored: { label: "In storage", tone: "amber" },
  returned: { label: "Returned", tone: "green" },
  donated: { label: "Donated", tone: "violet" },
  disposed: { label: "Disposed", tone: "slate" },
};

export const LF_RETURN_METHOD: Record<LfReturnMethod, string> = {
  in_person: "Collected in person",
  courier: "Sent by courier / post",
  handed_to_staff: "Handed to a colleague / front office",
  other: "Other",
};

export const lfCode = (n: number) => `LF-${String(n).padStart(4, "0")}`;

export interface LostFoundItem {
  id: string;
  item_no: number;
  property_id: string;
  room_id: string | null;
  description: string;
  category: LfCategory;
  found_location: string | null;
  found_at: string;
  found_by_name: string | null;
  found_by_user_id: string | null;
  guest_name: string | null;
  guest_contact: string | null;
  storage_location: string | null;
  valuable: boolean;
  hold_until: string | null;
  photo_path: string | null;
  status: LfStatus;
  returned_to: string | null;
  return_method: LfReturnMethod | null;
  closed_at: string | null;
  notes: string | null;
  created_at: string;
}
