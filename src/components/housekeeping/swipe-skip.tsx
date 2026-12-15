"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, ChevronsLeft, Loader2, MoonStar } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionState, SkipReason } from "@/lib/types";

const ACTION_W = 84;

const SkipCtx = React.createContext<{ open: boolean; toggle: () => void } | null>(null);

/** Small tap target for people who don't swipe. Renders nothing outside SwipeSkip. */
export function SkipToggle({ className }: { className?: string }) {
  const ctx = React.useContext(SkipCtx);
  if (!ctx) return null;
  return (
    <button type="button" onClick={ctx.toggle}
      className={cn("inline-flex items-center gap-0.5 text-xs font-medium text-navy-500 hover:text-navy-800", className)}>
      <ChevronsLeft className="size-3.5" />{ctx.open ? "Close" : "Refused / DND"}
    </button>
  );
}

/**
 * Wraps a cleaning task card. Swipe it left (touch or mouse drag) to reveal
 * "Refused" and "DND". Choosing one logs the task as not done with that
 * reason; the server action does the real work and the database checks it.
 * Put <SkipToggle /> inside the card for anyone who prefers to tap.
 */
export function SwipeSkip({
  enabled,
  onSkip,
  children,
  className,
}: {
  enabled: boolean;
  onSkip: (reason: SkipReason) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const [offset, setOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const [pending, start] = React.useTransition();
  const drag = React.useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null; id: number } | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);
  const max = ACTION_W * 2;
  const open = offset <= -max / 2;

  React.useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  if (!enabled) return <div className={className}>{children}</div>;

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button,a,input,textarea,select,[role=dialog]")) return;
    drag.current = { x: e.clientX, y: e.clientY, base: offset, axis: null, id: e.pointerId };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (d.axis === "x") {
        setDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
    }
    if (d.axis !== "x") return;
    setOffset(Math.max(-max - 24, Math.min(0, d.base + dx)));
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d || d.axis !== "x") return;
    setDragging(false);
    setOffset((o) => (o <= -max / 2 ? -max : 0));
  }

  function choose(reason: SkipReason) {
    start(async () => {
      const res = await onSkip(reason);
      setOffset(0);
      if (res?.ok) {
        toast.success(res.message ?? "Logged");
        router.refresh();
      } else if (res?.error) toast.error(res.error);
    });
  }

  return (
    <div ref={ref} className={cn("relative overflow-hidden rounded-2xl", className)}>
      <div className="absolute inset-y-0 right-0 flex" aria-hidden={!open}>
        <button type="button" tabIndex={open ? 0 : -1} disabled={pending} onClick={() => choose("refused")}
          className="flex flex-col items-center justify-center gap-1 bg-rose-600 text-xs font-semibold text-white disabled:opacity-60" style={{ width: ACTION_W }}>
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Ban className="size-5" />}Refused
        </button>
        <button type="button" tabIndex={open ? 0 : -1} disabled={pending} onClick={() => choose("dnd")}
          className="flex flex-col items-center justify-center gap-1 bg-violet-600 text-xs font-semibold text-white disabled:opacity-60" style={{ width: ACTION_W }}>
          {pending ? <Loader2 className="size-5 animate-spin" /> : <MoonStar className="size-5" />}DND
        </button>
      </div>
      <div
        className={cn("relative touch-pan-y select-none", !dragging && "transition-transform duration-200 ease-out")}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <SkipCtx.Provider value={{ open, toggle: () => setOffset(open ? 0 : -max) }}>{children}</SkipCtx.Provider>
      </div>
    </div>
  );
}
