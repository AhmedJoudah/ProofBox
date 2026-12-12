"use client";

import { useActionState } from "react";
import { changePassword, saveProfile, type SettingsState } from "@/app/(app)/settings/actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";

export function ProfileForm({
  fullName,
  notifyWarranty,
  notifyMaintenance,
  notifyEmail,
}: {
  fullName: string;
  notifyWarranty: boolean;
  notifyMaintenance: boolean;
  notifyEmail: boolean;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveProfile, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      {state.message && <FormAlert kind="success">{state.message}</FormAlert>}
      <Field id="full_name" label="Full name" required maxLength={100} defaultValue={fullName} autoComplete="name" />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-navy">Reminders</legend>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_warranty" defaultChecked={notifyWarranty} className="mt-0.5 size-4 accent-brand" />
          Warranty ending (30, 7 and 1 day before, and when it has ended)
        </label>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_maintenance" defaultChecked={notifyMaintenance} className="mt-0.5 size-4 accent-brand" />
          Maintenance (7 days before, on the day, and when overdue)
        </label>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_email" defaultChecked={notifyEmail} className="mt-0.5 size-4 accent-brand" />
          Also send these reminders to my email address
        </label>
      </fieldset>
      <SubmitButton pending={pending} pendingText="Saving…" className="sm:w-auto sm:px-6">Save</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<SettingsState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      {state.message && <FormAlert kind="success">{state.message}</FormAlert>}
      <Field id="current" label="Current password" type="password" autoComplete="current-password" required />
      <Field id="password" label="New password" type="password" autoComplete="new-password" required
        hint="At least 8 characters, with a letter and a number." />
      <Field id="confirm" label="Repeat new password" type="password" autoComplete="new-password" required />
      <SubmitButton pending={pending} pendingText="Changing…" className="sm:w-auto sm:px-6">Change password</SubmitButton>
    </form>
  );
}
