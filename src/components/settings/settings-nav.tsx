"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Building2, CreditCard, KeyRound, Mail, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/settings", label: "Profile", icon: User },
  { href: "/settings/account", label: "Account", icon: Mail },
  { href: "/settings/properties", label: "Property preferences", icon: Building2 },
  { href: "/settings/team", label: "Team", icon: Users },
  { href: "/settings/notifications", label: "Notifications", icon: Bell },
  { href: "/settings/subscription", label: "Subscription", icon: CreditCard },
  { href: "/settings/security", label: "Security & password", icon: KeyRound },
];

export function SettingsNav() {
  const path = usePathname();
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-thin lg:mx-0 lg:flex-col lg:px-0">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = path === href;
        return (
          <Link key={href} href={href} className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition", active ? "bg-white text-navy-950 shadow-card ring-1 ring-navy-100" : "text-navy-500 hover:bg-white/60 hover:text-navy-800")}>
            <Icon className={cn("size-4", active ? "text-ocean-600" : "text-navy-400")} />{label}
          </Link>
        );
      })}
    </nav>
  );
}
