"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BedDouble, Building2, Search, User } from "lucide-react";
import { quickSearch, type SearchResults } from "@/lib/actions/search";
import { Spinner } from "@/components/ui/misc";

export function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [results, setResults] = React.useState<SearchResults | null>(null);
  const [loading, setLoading] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const term = q.trim();
    if (term.length < 1) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      const r = await quickSearch(term);
      if (!cancelled) {
        setResults(r);
        setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  React.useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, []);

  const total = results ? results.rooms.length + results.guests.length + results.properties.length : 0;
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    setResults(null);
    router.push(href);
  };

  return (
    <div ref={ref} className="relative max-w-md min-w-0 flex-1">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-navy-400" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            if (!e.target.value.trim()) setResults(null);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search rooms, guests, properties…"
          aria-label="Global search"
          className="h-10 w-full rounded-xl border-0 bg-navy-50 pr-12 pl-9 text-sm text-navy-900 ring-1 ring-transparent transition ring-inset placeholder:text-navy-400 focus:bg-white focus:ring-ocean-500 focus:outline-none"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-navy-200 bg-white px-1.5 text-[10px] font-medium text-navy-400 sm:block">⌘K</kbd>
      </form>
      {open && q.trim() && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 animate-pop-in overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-navy-100 sm:min-w-96">
          {loading && !results && (
            <div className="flex items-center gap-2 px-4 py-6 text-sm text-navy-500">
              <Spinner /> Searching…
            </div>
          )}
          {results && total === 0 && <p className="px-4 py-6 text-center text-sm text-navy-500">No matches for “{q.trim()}”.</p>}
          {results && total > 0 && (
            <div className="max-h-[60vh] overflow-y-auto py-2 scrollbar-thin">
              <Group title="Rooms">
                {results.rooms.map((r) => (
                  <Item key={r.id} href={`/rooms/${r.id}`} icon={BedDouble} title={`Room ${r.room_number}${r.name ? ` · ${r.name}` : ""}`} sub={r.property_name} onGo={go} />
                ))}
              </Group>
              <Group title="Guests">
                {results.guests.map((g) => (
                  <Item key={g.id} href={`/guests/${g.id}`} icon={User} title={g.full_name} sub={g.phone} onGo={go} />
                ))}
              </Group>
              <Group title="Properties">
                {results.properties.map((p) => (
                  <Item key={p.id} href={`/properties/${p.id}`} icon={Building2} title={p.name} sub={p.address ?? ""} onGo={go} />
                ))}
              </Group>
            </div>
          )}
          <Link href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={() => setOpen(false)} className="block border-t border-navy-100 px-4 py-2.5 text-sm font-medium text-ocean-700 hover:bg-navy-50">
            See all results for “{q.trim()}”
          </Link>
        </div>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode[] }) {
  if (!children.length) return null;
  return (
    <div className="px-2 pb-1">
      <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-navy-400 uppercase">{title}</p>
      {children}
    </div>
  );
}

function Item({ href, icon: Icon, title, sub, onGo }: { href: string; icon: React.ElementType; title: string; sub: string; onGo: (h: string) => void }) {
  return (
    <button onClick={() => onGo(href)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-navy-50">
      <span className="flex size-8 items-center justify-center rounded-lg bg-navy-50 text-navy-500">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-navy-900">{title}</span>
        {sub && <span className="block truncate text-xs text-navy-500">{sub}</span>}
      </span>
    </button>
  );
}
