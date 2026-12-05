"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type FormState } from "../actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, {});

  return (
    <>
      <title>Forgot password · ProofBox</title>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter your account email and we will send you a reset link.
      </p>

      <form action={action} className="mt-6 space-y-4" noValidate>
        {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
        {state.message && <FormAlert kind="success">{state.message}</FormAlert>}
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
        />
        <SubmitButton pending={pending} pendingText="Sending…">
          Send reset link
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-brand-deep hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}
