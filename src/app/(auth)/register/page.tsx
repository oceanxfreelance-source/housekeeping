import Link from "next/link";
import type { Metadata } from "next";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Create your account</h1>
      <p className="mt-1.5 text-sm text-navy-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-ocean-700 hover:underline">Sign in</Link>
      </p>
      <RegisterForm />
    </>
  );
}
