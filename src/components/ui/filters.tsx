"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input, Select } from "./input";

/** Updates URL search params so filtered pages stay shareable and server-rendered. */
export function useQueryUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = React.useTransition();
  const update = React.useCallback(
    (changes: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v == null || v === "") next.delete(k);
        else next.set(k, v);
      }
      next.delete("page");
      const qs = next.toString();
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [params, pathname, router],
  );
  return { update, params, pending };
}

export function SearchFilter({ name = "q", placeholder = "Search…", className }: { name?: string; placeholder?: string; className?: string }) {
  const { update, params } = useQueryUpdater();
  const [value, setValue] = React.useState(params.get(name) ?? "");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <div className={cn("relative min-w-0 flex-1 sm:max-w-xs", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-navy-400" />
      <Input
        value={value}
        placeholder={placeholder}
        className="pl-9"
        aria-label={placeholder}
        onChange={(e) => {
          setValue(e.target.value);
          if (timer.current) clearTimeout(timer.current);
          const v = e.target.value;
          timer.current = setTimeout(() => update({ [name]: v.trim() }), 300);
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-navy-400 hover:text-navy-700"
          onClick={() => {
            setValue("");
            update({ [name]: null });
          }}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function SelectFilter({
  name,
  options,
  allLabel,
  className,
}: {
  name: string;
  options: { value: string; label: string }[];
  allLabel: string;
  className?: string;
}) {
  const { update, params } = useQueryUpdater();
  return (
    <Select
      aria-label={allLabel}
      className={cn("w-full sm:w-auto sm:min-w-40", className)}
      value={params.get(name) ?? ""}
      onChange={(e) => update({ [name]: e.target.value })}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

export function DateFilter({ name, label, className, fallback }: { name: string; label: string; className?: string; fallback?: string }) {
  const { update, params } = useQueryUpdater();
  return (
    <label className={cn("flex items-center gap-2 text-xs font-medium text-navy-500", className)}>
      <span className="shrink-0">{label}</span>
      <Input type="date" className="h-10 w-auto" value={params.get(name) ?? fallback ?? ""} onChange={(e) => update({ [name]: e.target.value })} />
    </label>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}
