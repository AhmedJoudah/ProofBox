"use client";

import { createClient } from "@/lib/supabase/client";
import { BUCKETS } from "@/lib/catalog";
import { formatBytes } from "@/lib/format";

type BucketKey = keyof typeof BUCKETS;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Checks type and size before uploading (the bucket enforces the same limits). */
export function checkFile(bucket: BucketKey, file: File): string | null {
  const cfg = BUCKETS[bucket];
  if (!(cfg.types as readonly string[]).includes(file.type)) {
    const allowed = cfg.types.map((t) => EXT[t].toUpperCase()).join(", ");
    return `This file type is not supported. Use ${allowed}.`;
  }
  if (file.size > cfg.maxBytes) return `File is too large (${formatBytes(file.size)}). Maximum is ${formatBytes(cfg.maxBytes)}.`;
  if (file.size === 0) return "The file is empty.";
  return null;
}

/**
 * Uploads straight from the browser to the user's private folder in Supabase
 * Storage (<user id>/<random>.<ext>). Storage policies reject any other folder.
 * Going direct avoids server upload-size limits (e.g. 4.5 MB on Vercel).
 */
export async function uploadToStorage(
  bucket: BucketKey,
  userId: string,
  file: File
): Promise<{ path: string } | { error: string }> {
  const problem = checkFile(bucket, file);
  if (problem) return { error: problem };

  const path = `${userId}/${crypto.randomUUID()}.${EXT[file.type]}`;
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(BUCKETS[bucket].id)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("[upload]", error.message);
    return { error: "Upload failed. Check your connection and try again." };
  }
  return { path };
}
