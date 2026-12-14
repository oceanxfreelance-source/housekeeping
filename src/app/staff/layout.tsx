import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { signOut } from "@/lib/actions/auth";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  if (profile.account_type !== "staff") redirect("/dashboard");
  return (
    <div className="min-h-dvh bg-navy-50/60">
      <header className="sticky top-0 z-20 border-b border-navy-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Logo compact />
          <form action={signOut}>
            <button className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-navy-500 hover:bg-navy-50 hover:text-navy-800">
              <LogOut className="size-4" />Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-4 pb-16">{children}</main>
    </div>
  );
}
