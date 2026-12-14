"use client";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Input } from "@/components/ui/input";
import { addTaskNote } from "@/lib/actions/housekeeping";

export function NoteForm({ taskId }: { taskId: string }) {
  return (
    <ActionForm action={addTaskNote.bind(null, taskId)} resetOnSuccess showErrorBanner={false} className="mt-4 flex gap-2">
      <Input name="note" placeholder="Add a note…" aria-label="Add a note" />
      <SubmitButton variant="secondary">Add</SubmitButton>
    </ActionForm>
  );
}
