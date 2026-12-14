import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck, RefreshCw, Settings, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ActionButton } from "@/components/ui/action-button";
import { LinkTabs } from "@/components/ui/tabs";
import { NotificationIcon } from "@/components/layout/notification-icon";
import { clearReadNotifications, deleteNotification, markAllNotificationsRead, refreshNotifications } from "@/lib/actions/notifications";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter = "all" } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(200);
  if (filter === "unread") q = q.is("read_at", null);
  const { data } = await q;
  const list = (data as Notification[]) ?? [];
  return (
    <>
      <PageHeader title="Notifications" description="Reminders about arrivals, departures and housekeeping"
        actions={
          <>
            <ActionButton variant="secondary" action={refreshNotifications}><RefreshCw /> Check now</ActionButton>
            <ActionButton variant="secondary" action={markAllNotificationsRead}><CheckCheck /> Mark all read</ActionButton>
            <ActionButton variant="ghost" action={clearReadNotifications} confirm={{ title: "Clear read notifications?", confirmLabel: "Clear" }}><Trash2 /> Clear read</ActionButton>
            <ButtonLink variant="ghost" href="/settings/notifications"><Settings /> Preferences</ButtonLink>
          </>
        } />
      <LinkTabs active={filter} tabs={[{ key: "all", label: "All", href: "/notifications" }, { key: "unread", label: "Unread", href: "/notifications?filter=unread" }]} />
      <Card>
        {list.length === 0 ? <EmptyState icon={Bell} title="No notifications" description="You're all caught up." /> : (
          <ul className="divide-y divide-navy-50">
            {list.map((n) => (
              <li key={n.id} className={cn("flex items-start gap-3 px-5 py-4", !n.read_at && "bg-ocean-50/30")}>
                <NotificationIcon type={n.type} />
                <Link href={n.link ?? "#"} className="min-w-0 flex-1">
                  <p className={cn("text-sm", n.read_at ? "text-navy-700" : "font-semibold text-navy-950")}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-navy-500">{n.body}</p>}
                  <p className="mt-1 text-xs text-navy-400">{timeAgo(n.created_at)}</p>
                </Link>
                <ActionButton variant="ghost" size="icon" aria-label="Delete notification" action={deleteNotification.bind(null, n.id)}><Trash2 /></ActionButton>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
