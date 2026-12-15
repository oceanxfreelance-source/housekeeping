"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, MoreHorizontal, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { signOut } from "@/lib/actions/auth";
import { NAV_ADMIN, NAV_MAIN, NAV_MOBILE_TABS, NAV_SECONDARY } from "./nav-items";
import { GlobalSearch } from "./global-search";
import { NotificationBell } from "./notification-bell";
import { InstallAppButton } from "./pwa";
import type { Notification } from "@/lib/types";

type ShellProps = {
  children: React.ReactNode;
  user: { name: string; email: string; isAdmin: boolean; company: string | null; openRequests?: number; teamPending?: number };
  unread: number;
  recent: Notification[];
  banner?: React.ReactNode;
};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ href, label, icon: Icon, onNavigate, count }: { href: string; label: string; icon: React.ElementType; onNavigate?: () => void; count?: number }) {
  const pathname = usePathname();
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition",
        active ? "bg-white/10 text-white" : "text-navy-300 hover:bg-white/5 hover:text-white",
      )}
    >
      <Icon className={cn("size-[18px] transition", active ? "text-ocean-300" : "text-navy-400 group-hover:text-navy-200")} />
      {label}
      {!!count && <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-px text-[11px] font-semibold text-white tabular-nums">{count}</span>}
    </Link>
  );
}

function SidebarContent({ user, onNavigate }: { user: ShellProps["user"]; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" onClick={onNavigate}>
          <Logo dark />
        </Link>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 scrollbar-thin" aria-label="Main">
        {NAV_MAIN.map((i) => (
          <NavLink key={i.href} {...i} onNavigate={onNavigate} count={i.href === "/requests" ? user.openRequests : i.href === "/team" ? user.teamPending : undefined} />
        ))}
        <div className="my-3 border-t border-white/10" />
        {NAV_SECONDARY.map((i) => (
          <NavLink key={i.href} {...i} onNavigate={onNavigate} />
        ))}
        {user.isAdmin && <NavLink {...NAV_ADMIN} onNavigate={onNavigate} />}
        <InstallAppButton className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium text-ocean-300 transition hover:bg-white/5 hover:text-white" />
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ocean-500/20 text-sm font-semibold text-ocean-200">
            {(user.name || user.email).slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name || "Your account"}</p>
            <p className="truncate text-xs text-navy-400">{user.company || user.email}</p>
          </div>
          <form action={signOut}>
            <button type="submit" className="rounded-lg p-2 text-navy-400 transition hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children, user, unread, recent, banner }: ShellProps) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-navy-950 lg:block print:hidden">
        <SidebarContent user={user} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal>
          <div className="absolute inset-0 animate-fade-in bg-navy-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] animate-fade-in bg-navy-950 shadow-pop">
            <button onClick={() => setOpen(false)} className="absolute top-4 right-3 rounded-lg p-2 text-navy-300 hover:bg-white/10" aria-label="Close menu">
              <X className="size-5" />
            </button>
            <SidebarContent user={user} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-20 print:hidden border-b border-navy-100 bg-white/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="-ml-1 rounded-lg p-2 text-navy-600 hover:bg-navy-50 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="size-5" />
            </button>
            <Link href="/dashboard" className="lg:hidden" aria-label="OceanX Housekeeping home">
              <Logo compact />
            </Link>
            <GlobalSearch />
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell unread={unread} recent={recent} />
            </div>
          </div>
        </header>
        <div className="print:hidden">{banner}</div>
        <main className="mx-auto w-full max-w-[1400px] px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12 print:max-w-none print:p-0">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 print:hidden border-t border-navy-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Quick">
        <div className="grid grid-cols-5">
          {NAV_MOBILE_TABS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link key={href} href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-ocean-700" : "text-navy-400")}>
                <Icon className="size-5" />
                {label}
              </Link>
            );
          })}
          <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-navy-400">
            <MoreHorizontal className="size-5" />
            More
          </button>
        </div>
      </nav>
    </div>
  );
}
