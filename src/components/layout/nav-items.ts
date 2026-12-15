import {
  BarChart3, BedDouble, Bell, BellRing, Building2, CalendarDays, ClipboardList, LayoutDashboard, Settings,
  Shield, SprayCan, Users, Wrench, CalendarRange, PackageSearch,
} from "lucide-react";

export const NAV_MAIN = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/properties", label: "Properties", icon: Building2 },
  { href: "/rooms", label: "Rooms", icon: BedDouble },
  { href: "/stays", label: "Stays", icon: ClipboardList },
  { href: "/guests", label: "Guests", icon: Users },
  { href: "/housekeeping", label: "Housekeeping", icon: SprayCan },
  { href: "/requests", label: "Requests", icon: BellRing },
  { href: "/lost-found", label: "Lost & found", icon: PackageSearch },
  { href: "/maintenance", label: "Maintenance", icon: Wrench },
  { href: "/team", label: "Team & roster", icon: CalendarRange },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];

export const NAV_SECONDARY = [
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const NAV_ADMIN = { href: "/admin", label: "OceanX Admin", icon: Shield };

export const NAV_MOBILE_TABS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/rooms", label: "Rooms", icon: BedDouble },
  { href: "/housekeeping", label: "Cleaning", icon: SprayCan },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
];
