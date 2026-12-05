"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { CompleteState } from "@/app/(app)/maintenance/actions";
import { FormAlert, SubmitButton, TextareaField } from "@/components/auth/form-parts";

export function CompleteForm({
  action,
  recurring,
}: {
  action: (prev: CompleteState, form: FormData) => Promise<CompleteState>;
  recurring: boolean;
}) {
  const [state, formAction, pending] = useActionState<CompleteState, FormData>(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      <TextareaField id="notes" label="Note (optional)" maxLength={2000} rows={2}
        placeholder="What was done, cost, who did it…" />
      <SubmitButton pending={pending} pendingText="Saving…" className="bg-emerald-600 hover:bg-emerald-700">
        <CheckCircle2 className="size-4" /> Mark as done
      </SubmitButton>
      <p className="text-xs text-muted-foreground">
        {recurring ? "The next due date is set automatically." : "This one-time task will be closed."}
      </p>
    </form>
  );
}
