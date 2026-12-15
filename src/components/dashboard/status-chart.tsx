"use client";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ROOM_STATUS, ROOM_STATUS_ORDER } from "@/lib/constants";
import type { RoomStatus } from "@/lib/types";

const COLORS: Record<RoomStatus, string> = {
  available: "#10b981",
  occupied: "#3b82f6",
  arrival_today: "#8b5cf6",
  departure_today: "#f59e0b",
  cleaning_required: "#f43f5e",
  cleaning_in_progress: "#0ea5e9",
  cleaned: "#14b8a6",
  standby: "#a78bfa",
  show_villa: "#fb923c",
  audit_villa: "#334e68",
  shutdown_villa: "#475569",
  maintenance: "#94a3b8",
};

export function StatusChart({ breakdown }: { breakdown: Partial<Record<RoomStatus, number>> }) {
  const data = ROOM_STATUS_ORDER.filter((s) => (breakdown[s] ?? 0) > 0).map((s) => ({ key: s, name: ROOM_STATUS[s].label, value: breakdown[s]! }));
  const total = data.reduce((a, b) => a + b.value, 0);
  if (!total) return <p className="py-10 text-center text-sm text-navy-400">Add rooms to see their status here.</p>;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative size-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} paddingAngle={2} stroke="none">
              {data.map((d) => <Cell key={d.key} fill={COLORS[d.key]} />)}
            </Pie>
            <Tooltip formatter={(v) => [`${v} rooms`, ""]} contentStyle={{ borderRadius: 12, border: "1px solid #e4eaf4", fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          <span className="text-[11px] text-navy-500">rooms</span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-1">
        {data.map((d) => (
          <li key={d.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 truncate text-navy-600"><span className="size-2.5 shrink-0 rounded-full" style={{ background: COLORS[d.key] }} />{d.name}</span>
            <span className="font-medium tabular-nums">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
