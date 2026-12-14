import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Database } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Setup required" };

export default function SetupPage() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center bg-navy-50 p-6">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm ring-1 ring-navy-100">
        <Logo />
        <div className="mt-8 flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Database className="size-5" /></div>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-navy-900">Almost ready — connect the database</h1>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">
          OceanX Housekeeping is deployed, but it isn&apos;t connected to a Supabase database yet, so sign-in and data are unavailable.
        </p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-navy-700">
          <li>In Vercel, open this project → <b>Storage</b> → <b>Create Database</b> → <b>Supabase</b>, and connect it to the project.</li>
          <li>In Supabase, open the <b>SQL Editor</b> and run each file in <code>supabase/migrations/</code> in order.</li>
          <li>Redeploy the project in Vercel.</li>
        </ol>
        <p className="mt-5 text-xs text-navy-500">Full instructions are in the project&apos;s README.</p>
      </div>
    </main>
  );
}
