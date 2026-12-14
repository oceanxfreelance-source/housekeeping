"use client";
import { ActionForm, FormActions, SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import type { ActionState, Guest } from "@/lib/types";
import { GuestFields } from "./guest-fields";

export function GuestForm({ guest, action, cancelHref, returnTo }: { guest?: Guest; action: (p: ActionState, fd: FormData) => Promise<ActionState>; cancelHref: string; returnTo?: string }) {
  return (
    <ActionForm action={action}>
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      <GuestFields guest={guest} />
      <FormActions>
        <ButtonLink href={cancelHref} variant="secondary">Cancel</ButtonLink>
        <SubmitButton>{guest ? "Save changes" : "Add guest"}</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}
