import { Bath, GlassWater, MessageSquare, Shirt, Sparkles, SprayCan, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RequestCategory } from "@/lib/types";

const MAP: Record<RequestCategory, { icon: React.ElementType; cls: string }> = {
  make_up_room: { icon: SprayCan, cls: "bg-sky-50 text-sky-600 ring-sky-100" },
  towels: { icon: Bath, cls: "bg-cyan-50 text-cyan-600 ring-cyan-100" },
  amenities: { icon: Sparkles, cls: "bg-violet-50 text-violet-600 ring-violet-100" },
  water: { icon: GlassWater, cls: "bg-blue-50 text-blue-600 ring-blue-100" },
  laundry: { icon: Shirt, cls: "bg-teal-50 text-teal-600 ring-teal-100" },
  maintenance: { icon: Wrench, cls: "bg-orange-50 text-orange-600 ring-orange-100" },
  other: { icon: MessageSquare, cls: "bg-navy-50 text-navy-600 ring-navy-100" },
};

export function requestIcon(category: RequestCategory) {
  return MAP[category] ?? MAP.other;
}

export function RequestIcon({ category, className, size = "md" }: { category: RequestCategory; className?: string; size?: "md" | "lg" }) {
  const { icon: Icon, cls } = requestIcon(category);
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-xl ring-1", size === "lg" ? "size-12 [&_svg]:size-6" : "size-10 [&_svg]:size-5", cls, className)}>
      <Icon />
    </span>
  );
}
