"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import {
  addMember, changePassword, deleteMember, saveProfile, type SettingsState,
} from "@/app/(app)/settings/actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-parts";
import { PlusBadge } from "@/components/plans/plan-ui";
import { MAINTENANCE_DAY_CHOICES, WARRANTY_DAY_CHOICES } from "@/lib/plans";

export function ProfileForm({
  fullName,
  notifyWarranty,
  notifyMaintenance,
  notifyEmail,
  isPlus,
  warrantyDays,
  maintenanceDays,
}: {
  fullName: string;
  notifyWarranty: boolean;
  notifyMaintenance: boolean;
  notifyEmail: boolean;
  isPlus: boolean;
  /** Days in effect for a Plus user (their choice or the Plus default). */
  warrantyDays: number[];
  maintenanceDays: number[];
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveProfile, {});
  const list = (d: number[]) => d.slice().sort((a, b) => b - a).join(", ");
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      {state.message && <FormAlert kind="success">{state.message}</FormAlert>}
      <Field id="full_name" label="Full name" required maxLength={100} defaultValue={fullName} autoComplete="name" />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-navy">Reminders</legend>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_warranty" defaultChecked={notifyWarranty} className="mt-0.5 size-4 accent-brand" />
          {isPlus
            ? `Warranty ending (${list(warrantyDays)} days before, and when it has ended)`
            : "Warranty ending (7 days before the end date)"}
        </label>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_maintenance" defaultChecked={notifyMaintenance} className="mt-0.5 size-4 accent-brand" />
          {isPlus
            ? `Maintenance (${maintenanceDays.length ? list(maintenanceDays) + " days before, " : ""}on the day, and when overdue)`
            : "Maintenance (on the due day, and when overdue)"}
        </label>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="notify_email" defaultChecked={notifyEmail} className="mt-0.5 size-4 accent-brand" />
          Also send these reminders to my email address{isPlus ? " (priority delivery)" : ""}
        </label>
      </fieldset>

      {isPlus ? (
        <fieldset className="space-y-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-navy">
            Reminder days <PlusBadge className="ml-1" />
          </legend>
          <input type="hidden" name="custom_days" value="1" />
          <DayChoices name="warranty_days" label="Warranty: remind me this many days before it ends"
            choices={WARRANTY_DAY_CHOICES} selected={warrantyDays} />
          <DayChoices name="maintenance_days" label="Maintenance: remind me this many days before it is due"
            choices={MAINTENANCE_DAY_CHOICES} selected={maintenanceDays} />
          <p className="text-xs text-muted-foreground">Pick at least one warranty day. New choices apply from the next daily check (06:00).</p>
        </fieldset>
      ) : (
        <p className="text-sm text-muted-foreground">
          Want reminders 30, 14, 7 and 1 day before, or your own days?{" "}
          <Link href="/plans?feature=reminders" className="font-medium text-brand-deep hover:underline">ProofBox Plus</Link>
        </p>
      )}
      <SubmitButton pending={pending} pendingText="Saving…" className="sm:w-auto sm:px-6">Save</SubmitButton>
    </form>
  );
}

function DayChoices({ name, label, choices, selected }: { name: string; label: string; choices: number[]; selected: number[] }) {
  return (
    <div>
      <p className="mb-1.5 text-sm text-ink">{label}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((d) => (
          <label key={d} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-light">
            <input type="checkbox" name={name} value={d} defaultChecked={selected.includes(d)} className="size-3.5 accent-brand" />
            {d} {d === 1 ? "day" : "days"}
          </label>
        ))}
      </div>
    </div>
  );
}

export function HouseholdForm({ members }: { members: { id: string; name: string; products: number }[] }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addMember, {});
  return (
    <div className="space-y-4">
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}
      {members.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span>
                <span className="font-medium text-navy">{m.name}</span>
                <span className="text-muted-foreground"> · {m.products} {m.products === 1 ? "product" : "products"}</span>
              </span>
              <form action={deleteMember.bind(null, m.id)}>
                <button type="submit" aria-label={`Remove ${m.name}`}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface hover:text-red-600">
                  <Trash2 className="size-4" />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Field id="member_name" label="Add a household member" maxLength={60} placeholder="e.g. Mum, Ali, Kids' room" />
        </div>
        <SubmitButton pending={pending} pendingText="Adding…" className="sm:w-auto sm:px-5">Add</SubmitButton>
      </form>
      <p className="text-xs text-muted-foreground">
        Then choose &quot;Belongs to&quot; on a product. Removing a member keeps their products (they move back to you).
      </p>
    </div>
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
