import Link from "next/link";
import type { Metadata } from "next";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Reset your password</h1>
      <p className="mt-1.5 text-sm text-navy-500">Enter your email and we will send you a secure reset link.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm text-navy-500">
        Remembered it? <Link href="/login" className="font-medium text-ocean-700 hover:underline">Back to sign in</Link>
      </p>
    </>
  );
}
