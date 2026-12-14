import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">Sign in</h1>
      <p className="mt-1.5 text-sm text-navy-500">
        New to OceanX Housekeeping?{" "}
        <Link href="/register" className="font-medium text-ocean-700 hover:underline">Create an account</Link>
      </p>
      {sp.confirm && <Alert tone="info" className="mt-6">We sent you a confirmation link. Confirm your email, then sign in.</Alert>}
      {sp.error && <Alert tone="error" className="mt-6">That link is invalid or has expired. Please try again.</Alert>}
      <LoginForm next={sp.next} />
    </>
  );
}
