"use client";

import { useActionState } from "react";
import { activateDemoPlus, type PlanState } from "@/app/(app)/plans/actions";
import { FormAlert, SubmitButton } from "@/components/auth/form-parts";

export function DemoCheckoutForm() {
  const [state, action, pending] = useActionState<PlanState, FormData>(activateDemoPlus, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" name="confirm" className="mt-0.5 size-4 accent-brand" />
        I understand this is a demonstration: Plus is activated without any payment.
      </label>
      <SubmitButton pending={pending} pendingText="Activating…" className="sm:w-auto sm:px-6">
        Activate Plus (demo)
      </SubmitButton>
    </form>
  );
}
