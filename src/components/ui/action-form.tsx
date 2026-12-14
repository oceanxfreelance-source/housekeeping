"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Alert, Spinner } from "./misc";
import { Button, type ButtonProps } from "./button";
import { Field } from "./input";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const FormCtx = React.createContext<{ state: ActionState; pending: boolean }>({ state: {}, pending: false });
export const useFormCtx = () => React.useContext(FormCtx);

/**
 * Form bound to a server action. Shows validation errors inline, toasts on
 * success/failure, and navigates or refreshes afterwards. Inputs keep their
 * values when validation fails.
 */
export function ActionForm({
  action,
  children,
  className,
  successMessage,
  redirectTo,
  onSuccess,
  resetOnSuccess,
  showErrorBanner = true,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  successMessage?: string;
  redirectTo?: string;
  onSuccess?: (state: ActionState) => void;
  resetOnSuccess?: boolean;
  showErrorBanner?: boolean;
}) {
  const router = useRouter();
  const formRef = React.useRef<HTMLFormElement>(null);
  const [state, setState] = React.useState<ActionState>({});
  const [pending, startTransition] = React.useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await action(state, fd);
      setState(result ?? {});
      if (result?.ok) {
        const msg = result.message ?? successMessage;
        if (msg) toast.success(msg);
        if (resetOnSuccess) formRef.current?.reset();
        onSuccess?.(result);
        const to = result.redirectTo ?? redirectTo;
        if (to) router.push(to);
        else router.refresh();
      } else if (result?.error) {
        toast.error(result.error);
      }
    });
  }

  return (
    <FormCtx.Provider value={{ state, pending }}>
      <form ref={formRef} onSubmit={handleSubmit} className={className} noValidate>
        {showErrorBanner && state.error && !state.ok && (
          <Alert tone="error" className="mb-5">
            {state.error}
          </Alert>
        )}
        {children}
      </form>
    </FormCtx.Provider>
  );
}

/** Field wrapper that reads its error from the enclosing ActionForm. */
export function FormField(props: Omit<React.ComponentProps<typeof Field>, "error" | "htmlFor"> & { name: string }) {
  const { state } = useFormCtx();
  const { name, ...rest } = props;
  return <Field htmlFor={name} error={state.fieldErrors?.[name]} {...rest} />;
}

export function SubmitButton({ children, className, ...props }: ButtonProps) {
  const { pending } = useFormCtx();
  return (
    <Button type="submit" disabled={pending || props.disabled} className={cn(className)} {...props}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}

export function FormActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mt-6 flex flex-col-reverse gap-2 border-t border-navy-100 pt-5 sm:flex-row sm:justify-end", className)}>{children}</div>;
}
