import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <defs>
        <linearGradient id="oxg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0b9fcc" />
          <stop offset="1" stopColor="#1b2848" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#oxg)" />
      <path d="M8 23c3.2 0 3.2-3 6.4-3s3.2 3 6.4 3 3.2-3 6.4-3 3.2 3 4.8 3" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M8 28.5c3.2 0 3.2-3 6.4-3s3.2 3 6.4 3 3.2-3 6.4-3 3.2 3 4.8 3" stroke="#a9e7fa" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8" />
      <circle cx="20" cy="13" r="3.4" fill="#fff" />
    </svg>
  );
}

export function Logo({ className, dark = false, compact = false }: { className?: string; dark?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="leading-none">
          <span className={cn("block text-[17px] font-bold tracking-tight", dark ? "text-white" : "text-navy-950")}>
            Ocean<span className="text-ocean-500">X</span>
          </span>
          <span className={cn("mt-0.5 block text-[10.5px] font-semibold tracking-[0.14em] uppercase", dark ? "text-navy-300" : "text-navy-400")}>
            Housekeeping
          </span>
        </span>
      )}
    </span>
  );
}
