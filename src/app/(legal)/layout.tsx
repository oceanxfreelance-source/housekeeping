import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white">
      <header className="border-b border-navy-100">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/"><Logo /></Link>
          <Link href="/register" className="text-sm font-medium text-ocean-700 hover:text-ocean-800">Start free trial</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-12 text-[15px] leading-relaxed text-navy-700 [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h1]:text-navy-950 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-navy-900 [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </main>
      <footer className="border-t border-navy-100 py-8 text-center text-sm text-navy-400">
        © {new Date().getFullYear()} OceanX · <Link href="/terms" className="hover:text-navy-700">Terms</Link> · <Link href="/privacy" className="hover:text-navy-700">Privacy</Link>
      </footer>
    </div>
  );
}
