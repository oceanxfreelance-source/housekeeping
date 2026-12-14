import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { getUser } from "@/lib/auth";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  if (!(await getUser())) redirect("/forgot-password");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-white px-5">
      <div className="w-full max-w-sm">
        <Logo />
        <h1 className="mt-10 text-2xl font-semibold tracking-tight text-navy-950">Choose a new password</h1>
        <p className="mt-1.5 text-sm text-navy-500">Use at least 8 characters.</p>
        <ResetForm />
      </div>
    </div>
  );
}
