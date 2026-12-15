"use client";
import { Check } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { setDesignation } from "@/lib/actions/rooms";
import { ROOM_DESIGNATION } from "@/lib/constants";
import type { RoomDesignation } from "@/lib/types";

export function DesignationPicker({ roomId, current }: { roomId: string; current: RoomDesignation | null }) {
  const options: { value: RoomDesignation | null; label: string; description: string }[] = [
    { value: null, label: "None", description: "Normal room" },
    ...(Object.entries(ROOM_DESIGNATION) as [RoomDesignation, { label: string; description: string }][]).map(([value, v]) => ({ value, ...v })),
  ];
  return (
    <div className="grid gap-2">
      {options.map((o) => (
        <ActionButton key={o.label} variant={current === o.value ? "primary" : "secondary"} className="h-auto justify-start py-2.5 text-left"
          action={setDesignation.bind(null, roomId, o.value)}>
          <span className="flex flex-1 flex-col">
            <span className="font-semibold">{o.label}</span>
            <span className="text-xs font-normal opacity-75">{o.description}</span>
          </span>
          {current === o.value && <Check />}
        </ActionButton>
      ))}
    </div>
  );
}
