import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { Logo } from "@/components/brand/logo";
import { AdminNav } from "@/components/admin/admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · OceanX Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-navy-950 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo dark compact />
          <span className="rounded-md bg-ocean-500/20 px-2 py-0.5 text-xs font-semibold tracking-wide text-ocean-200 uppercase">Admin</span>
          <AdminNav />
          <Link href="/dashboard" className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-sm text-navy-300 hover:text-white"><ArrowLeft className="size-4" /> <span className="hidden sm:inline">Back to app</span></Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
