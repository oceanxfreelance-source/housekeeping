export type CalEventType = "arrival" | "departure" | "checkin" | "checkout" | "cleaning";

export type CalEvent = {
  id: string;
  type: CalEventType;
  date: string;
  title: string;
  subtitle: string;
  href: string;
  time?: string;
  status?: string;
  details: { label: string; value: string }[];
  editHref?: string;
};

export const EVENT_STYLE: Record<CalEventType, { label: string; chip: string; dot: string }> = {
  arrival: { label: "Arrival", chip: "bg-violet-50 text-violet-800 ring-violet-200 hover:bg-violet-100", dot: "bg-violet-500" },
  departure: { label: "Expected departure", chip: "bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100", dot: "bg-amber-500" },
  checkin: { label: "Check-in", chip: "bg-blue-50 text-blue-800 ring-blue-200 hover:bg-blue-100", dot: "bg-blue-500" },
  checkout: { label: "Check-out", chip: "bg-slate-100 text-slate-700 ring-slate-200 hover:bg-slate-200", dot: "bg-slate-500" },
  cleaning: { label: "Cleaning", chip: "bg-teal-50 text-teal-800 ring-teal-200 hover:bg-teal-100", dot: "bg-teal-500" },
};
