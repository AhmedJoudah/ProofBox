"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type FormState } from "../actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";

export function LoginForm({
  next,
  notice,
  linkError,
}: {
  next: string;
  notice?: string;
  linkError?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Log in to your ProofBox account.</p>

      <form action={action} className="mt-6 space-y-4" noValidate>
        {notice && !state.error && <FormAlert kind="info">{notice}</FormAlert>}
        {linkError && !state.error && <FormAlert kind="error">{linkError}</FormAlert>}
        {state.error && <FormAlert kind="error">{state.error}</FormAlert>}

        <input type="hidden" name="next" value={next} />
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
        />
        <div className="space-y-1.5">
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
          />
          <div className="text-right">
            <Link href="/forgot-password" className="text-sm font-medium text-brand-deep hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        <SubmitButton pending={pending} pendingText="Logging in…">
          Log in
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to ProofBox?{" "}
        <Link href="/register" className="font-medium text-brand-deep hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
