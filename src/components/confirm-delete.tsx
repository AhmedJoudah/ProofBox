"use client";

import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";

/**
 * Two-step delete: first click asks, second click deletes.
 * `action` is a server action that deletes and redirects.
 */
export function ConfirmDelete({
  action,
  label,
  question,
}: {
  action: () => Promise<void>;
  label: string;
  question: string;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        <Trash2 className="size-4" /> {label}
      </button>
    );
  }

  return (
    <div role="alertdialog" aria-label={question} className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
      <span className="text-sm text-red-900">{question}</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => action())}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
      >
        {pending && <Loader2 className="size-3.5 animate-spin" />} Yes, delete
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAsking(false)}
        className="h-8 rounded-md px-3 text-sm font-medium text-navy hover:bg-white"
      >
        Cancel
      </button>
    </div>
  );
}
