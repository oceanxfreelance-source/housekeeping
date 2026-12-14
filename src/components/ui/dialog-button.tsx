"use client";
import * as React from "react";
import { Button, type ButtonProps } from "./button";
import { Dialog } from "./dialog";

const CloseCtx = React.createContext<() => void>(() => {});
export const useCloseDialog = () => React.useContext(CloseCtx);

/** Button that opens a dialog containing arbitrary content (e.g. a form). */
export function DialogButton({
  title,
  description,
  children,
  label,
  size,
  ...props
}: Omit<ButtonProps, "children" | "size"> & {
  title: string;
  description?: string;
  label: React.ReactNode;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  buttonSize?: ButtonProps["size"];
}) {
  const [open, setOpen] = React.useState(false);
  const { buttonSize, ...rest } = props as typeof props & { buttonSize?: ButtonProps["size"] };
  return (
    <>
      <Button {...rest} size={buttonSize} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description={description} size={size}>
        <CloseCtx.Provider value={() => setOpen(false)}>{children}</CloseCtx.Provider>
      </Dialog>
    </>
  );
}
