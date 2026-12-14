"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import type { Notification } from "@/lib/types";
import { NotificationIcon } from "./notification-icon";

export function NotificationBell({ unread, recent }: { unread: number; recent: Notification[] }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const router = useRouter();

  React.useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-xl p-2.5 text-navy-500 transition hover:bg-navy-50 hover:text-navy-800"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-pop-in overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-navy-100">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button
                className="inline-flex items-center gap-1 text-xs font-medium text-ocean-700 hover:underline"
                onClick={async () => {
                  await markAllNotificationsRead();
                  router.refresh();
                }}
              >
                <CheckCheck className="size-3.5" /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-navy-50 overflow-y-auto scrollbar-thin">
            {recent.length === 0 && <li className="px-4 py-10 text-center text-sm text-navy-400">You are all caught up.</li>}
            {recent.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.link ?? "/notifications"}
                  onClick={() => {
                    setOpen(false);
                    if (!n.read_at) void markNotificationRead(n.id);
                  }}
                  className={cn("flex gap-3 px-4 py-3 transition hover:bg-navy-50/60", !n.read_at && "bg-ocean-50/40")}
                >
                  <NotificationIcon type={n.type} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", n.read_at ? "text-navy-700" : "font-semibold text-navy-900")}>{n.title}</p>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-navy-500">{n.body}</p>}
                    <p className="mt-1 text-[11px] text-navy-400">{timeAgo(n.created_at)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-navy-100 px-4 py-2.5 text-center text-sm font-medium text-ocean-700 hover:bg-navy-50">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
