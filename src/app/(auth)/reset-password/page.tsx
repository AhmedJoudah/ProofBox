"use client";

import Link from "next/link";
import { useActionState } from "react";
import { updatePassword, type FormState } from "../actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";

/** Reached from the email link via /auth/callback, which signs the user in first. */
export default function ResetPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, {});

  return (
    <>
      <title>Set new password · ProofBox</title>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter a new password for your account.
      </p>

      <form action={action} className="mt-6 space-y-4" noValidate>
        {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
        <Field
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          required
        />
        <Field
          id="confirm"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          required
        />
        <SubmitButton pending={pending} pendingText="Saving…">
          Save new password
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Link expired?{" "}
        <Link href="/forgot-password" className="font-medium text-brand-deep hover:underline">
          Request a new one
        </Link>
      </p>
    </>
  );
}
