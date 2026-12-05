"use client";

import { useRef, useState } from "react";
import { FileCheck2, Loader2, Paperclip, X } from "lucide-react";
import { uploadToStorage } from "@/lib/storage-upload";
import { FormAlert } from "@/components/auth/form-parts";

/**
 * Optional warranty document (certificate, card, PDF). Uploads straight away
 * into the private "warranty-docs" bucket and stores the path in a hidden field.
 */
export function DocumentPicker({
  userId,
  name,
  initialPath,
  onBusyChange,
}: {
  userId: string;
  name: string;
  initialPath?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [path, setPath] = useState(initialPath ?? "");
  const [label, setLabel] = useState(initialPath ? "Warranty document attached" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    const res = await uploadToStorage("warrantyDocs", userId, file);
    setBusy(false);
    onBusyChange?.(false);
    if (inputRef.current) inputRef.current.value = "";
    if ("error" in res) return setError(res.error);
    setPath(res.path);
    setLabel(file.name);
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-navy">Warranty document (optional)</p>
      <input type="hidden" name={name} value={path} />
      <div className="flex flex-wrap items-center gap-2">
        {path ? (
          <span className="inline-flex max-w-full items-center gap-2 rounded-lg bg-brand-light px-3 py-2 text-sm text-navy">
            <FileCheck2 className="size-4 shrink-0" /> <span className="truncate">{label}</span>
          </span>
        ) : null}
        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium text-navy hover:bg-surface focus-within:ring-3 focus-within:ring-ring/50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
          {busy ? "Uploading…" : path ? "Replace" : "Attach file"}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="sr-only"
            disabled={busy}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        {path && !busy && (
          <button
            type="button"
            onClick={() => {
              setPath("");
              setLabel("");
            }}
            className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            <X className="size-4" /> Remove
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Warranty certificate or card: JPG, PNG or PDF, up to 10 MB.</p>
      {error && <FormAlert kind="error">{error}</FormAlert>}
    </div>
  );
}
