"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { uploadToStorage } from "@/lib/storage-upload";
import { FormAlert } from "@/components/auth/form-parts";

/**
 * Optional product photo. Uploads as soon as a file is chosen and puts the
 * stored path into a hidden "image_path" field for the form.
 */
export function ImagePicker({
  userId,
  initialPath,
  initialUrl,
  onBusyChange,
}: {
  userId: string;
  initialPath?: string;
  initialUrl?: string | null;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [path, setPath] = useState(initialPath ?? "");
  const [preview, setPreview] = useState<string | null>(initialUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    const result = await uploadToStorage("productImages", userId, file);
    setBusy(false);
    onBusyChange?.(false);
    if (inputRef.current) inputRef.current.value = "";
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setPath(result.path);
    setPreview(URL.createObjectURL(file));
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-navy">Product photo (optional)</p>
      <input type="hidden" name="image_path" value={path} />
      <div className="flex items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface">
          {busy ? (
            <Loader2 className="size-5 animate-spin text-brand-deep" />
          ) : preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- private signed URL, not optimisable
            <img src={preview} alt="Product photo" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-6 text-muted-foreground" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-line bg-white px-3 text-sm font-medium text-navy hover:bg-surface focus-within:ring-3 focus-within:ring-ring/50">
            {path ? "Change photo" : "Choose photo"}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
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
                setPreview(null);
              }}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <X className="size-4" /> Remove
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">JPG, PNG or WEBP, up to 5 MB. Only you can see it.</p>
      {error && <FormAlert kind="error">{error}</FormAlert>}
    </div>
  );
}
