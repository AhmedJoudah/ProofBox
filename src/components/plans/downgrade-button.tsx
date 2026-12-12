"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { downgradeToFree } from "@/app/(app)/plans/actions";

function Confirm() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="inline-flex h-10 items-center rounded-lg bg-navy px-4 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-60">
      {pending ? "Switching…" : "Yes, switch to Free"}
    </button>
  );
}

/** Two-step downgrade: explains what changes before switching. */
export function DowngradeButton() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy hover:bg-surface">
        Switch to Free
      </button>
    );
  }
  return (
    <form action={downgradeToFree} className="space-y-3 rounded-xl border border-line bg-surface/60 p-4 text-sm">
      <p className="text-ink">
        All your products, receipts, tasks and household members are kept. From now on: at most 10 products
        (no new ones while you have more), warranty reminders only 7 days before, no new repeating schedules,
        and no insights or export.
      </p>
      <div className="flex flex-wrap gap-2">
        <Confirm />
        <button type="button" onClick={() => setOpen(false)}
          className="inline-flex h-10 items-center rounded-lg px-3 font-medium text-brand-deep hover:bg-white">
          Keep Plus
        </button>
      </div>
    </form>
  );
}
