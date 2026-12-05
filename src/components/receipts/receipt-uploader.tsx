"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { checkFile, uploadToStorage } from "@/lib/storage-upload";
import { createReceipt } from "@/app/(app)/receipts/actions";
import { FormAlert } from "@/components/auth/form-parts";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Drop zone / file chooser for a receipt. Uploads, then records it on the server. */
export function ReceiptUploader({ userId }: { userId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function choose(f: File | undefined) {
    if (!f) return;
    setError(checkFile("receipts", f));
    setFile(f);
  }

  async function upload() {
    if (!file) return;
    const problem = checkFile("receipts", file);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const up = await uploadToStorage("receipts", userId, file);
    if ("error" in up) {
      setBusy(false);
      return setError(up.error);
    }
    // On success the server redirects to the receipt page.
    const res = await createReceipt({ path: up.path, filename: file.name, mimeType: file.type, size: file.size });
    if (res?.error) {
      setBusy(false);
      setError(res.error);
    }
  }

  return (
    <div className="space-y-4">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-white px-6 py-12 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50",
          dragging ? "border-brand bg-brand-light" : "border-line hover:border-brand-soft"
        )}
      >
        <span className="inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
          <FileUp className="size-6" />
        </span>
        <span className="font-medium text-navy">
          {file ? file.name : "Choose a receipt or drop it here"}
        </span>
        <span className="text-sm text-muted-foreground">
          {file ? formatBytes(file.size) : "JPG, PNG or PDF · up to 10 MB · on a phone you can take a photo"}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          className="sr-only"
          disabled={busy}
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </label>

      {error && <FormAlert kind="error">{error}</FormAlert>}

      <button
        type="button"
        onClick={upload}
        disabled={!file || busy || Boolean(error)}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Uploading…
          </>
        ) : (
          "Upload receipt"
        )}
      </button>
    </div>
  );
}
