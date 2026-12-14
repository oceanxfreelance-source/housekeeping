"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionState } from "@/lib/types";
import { Button, type ButtonProps } from "./button";
import { Dialog } from "./dialog";
import { Spinner } from "./misc";

/** Button that runs a (bound) server action, optionally after confirmation. */
export function ActionButton({
  action,
  children,
  confirm,
  successMessage,
  redirectTo,
  ...props
}: Omit<ButtonProps, "onClick" | "action"> & {
  action: () => Promise<ActionState>;
  confirm?: { title: string; description?: string; confirmLabel?: string; danger?: boolean };
  successMessage?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  function run() {
    start(async () => {
      const res = await action();
      setOpen(false);
      if (res?.ok) {
        toast.success(res.message ?? successMessage ?? "Done");
        const to = res.redirectTo ?? redirectTo;
        if (to) router.push(to);
        else router.refresh();
      } else {
        toast.error(res?.error ?? "Something went wrong");
      }
    });
  }

  return (
    <>
      <Button {...props} disabled={pending || props.disabled} onClick={() => (confirm ? setOpen(true) : run())}>
        {pending && !confirm ? <Spinner /> : null}
        {children}
      </Button>
      {confirm && (
        <Dialog open={open} onClose={() => !pending && setOpen(false)} title={confirm.title} size="sm">
          {confirm.description && <p className="text-sm text-navy-600">{confirm.description}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant={confirm.danger ? "danger" : "primary"} onClick={run} disabled={pending}>
              {pending && <Spinner />}
              {confirm.confirmLabel ?? "Confirm"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
