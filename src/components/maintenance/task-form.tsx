"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { TaskFormState, TaskValues } from "@/app/(app)/maintenance/actions";
import { RECURRENCE_UNITS } from "@/lib/maintenance";
import { Field, FormAlert, SelectField, SubmitButton, TextareaField } from "@/components/auth/form-parts";

type Props = {
  action: (prev: TaskFormState, form: FormData) => Promise<TaskFormState>;
  initial: TaskValues;
  products: { value: string; label: string }[];
  submitLabel: string;
  cancelHref: string;
};

export function TaskForm({ action, initial, products, submitLabel, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState<TaskFormState, FormData>(action, {});
  const v = state.values ?? initial;
  const [repeats, setRepeats] = useState(initial.repeats === "on");

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.error && <FormAlert kind="error">{state.error}</FormAlert>}

      <section className="grid gap-4 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <SelectField
            id="product_id"
            label="Product *"
            options={[{ value: "", label: "Choose a product…" }, ...products]}
            defaultValue={v.product_id ?? ""}
            required
          />
        </div>
        <div className="sm:col-span-2">
          <Field id="task_name" label="Task *" required maxLength={200} defaultValue={v.task_name}
            placeholder="e.g. Replace water filter, oil change, clean AC filter" />
        </div>
        <Field id="due_date" label="Due date *" type="date" required defaultValue={v.due_date} />
        <div />

        <div className="space-y-3 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm font-medium text-navy">
            <input
              type="checkbox"
              name="repeats"
              checked={repeats}
              onChange={(e) => setRepeats(e.target.checked)}
              className="size-4 accent-brand"
            />
            Repeats
          </label>
          {repeats && (
            <div className="grid max-w-sm grid-cols-[110px_1fr] gap-3">
              <Field id="recurrence_value" label="Every" type="number" min={1} max={120} step={1}
                inputMode="numeric" defaultValue={v.recurrence_value || "1"} />
              <SelectField id="recurrence_unit" label="Unit" options={RECURRENCE_UNITS}
                defaultValue={v.recurrence_unit || "month"} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            When you mark a repeating task as done, the next due date is set automatically.
          </p>
        </div>

        <div className="sm:col-span-2">
          <TextareaField id="description" label="Notes" maxLength={2000} defaultValue={v.description}
            placeholder="Part number, service company, how to do it…" />
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-navy sm:col-span-2">
          <input
            type="checkbox"
            name="reminders_enabled"
            defaultChecked={v.reminders_enabled === "on"}
            className="size-4 accent-brand"
          />
          Remind me (7 days before, on the day, and when overdue)
        </label>
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-white px-5 text-[15px] font-medium text-navy hover:bg-surface"
        >
          Cancel
        </Link>
        <SubmitButton pending={pending} pendingText="Saving…" className="sm:w-auto sm:px-6">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
