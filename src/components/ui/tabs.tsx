import Link from "next/link";
import { cn } from "@/lib/utils";

export function LinkTabs({ tabs, active }: { tabs: { href: string; label: string; key: string; count?: number }[]; active: string }) {
  return (
    <div className="mb-5 overflow-x-auto scrollbar-thin">
      <nav className="inline-flex min-w-max gap-1 rounded-xl bg-navy-100/60 p-1">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            scroll={false}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
              t.key === active ? "bg-white text-navy-950 shadow-sm" : "text-navy-500 hover:text-navy-800",
            )}
          >
            {t.label}
            {t.count != null && <span className="ml-1.5 text-xs text-navy-400 tabular-nums">{t.count}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}
