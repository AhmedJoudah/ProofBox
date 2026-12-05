"use client";

import Link from "next/link";
import { useActionState } from "react";
import { register, type FormState } from "../actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";

export default function RegisterPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(register, {});

  if (state.message) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
        <div className="mt-6">
          <FormAlert kind="success">{state.message}</FormAlert>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already confirmed?{" "}
          <Link href="/login" className="font-medium text-brand-deep hover:underline">
            Log in
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <title>Create account · ProofBox</title>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Start keeping your receipts and warranties in one place.
      </p>

      <form action={action} className="mt-6 space-y-4" noValidate>
        {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
        <Field
          id="full_name"
          label="Full name"
          autoComplete="name"
          required
          defaultValue={state.values?.full_name}
        />
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          required
        />
        <Field
          id="confirm"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          required
        />
        <SubmitButton pending={pending} pendingText="Creating account…">
          Create account
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-deep hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
