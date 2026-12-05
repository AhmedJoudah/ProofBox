"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BUCKETS } from "@/lib/catalog";
import { isUUID } from "@/lib/parse";

/**
 * Records a receipt that the browser has already uploaded to Storage.
 * Re-checks everything the browser sent: folder, type, size and that the file exists.
 */
export async function createReceipt(input: {
  path: string;
  filename: string;
  mimeType: string;
  size: number;
}): Promise<{ error: string } | void> {
  const user = await getCurrentUser();
  const cfg = BUCKETS.receipts;
  const { path, mimeType, size } = input;
  const filename = (input.filename || "receipt").slice(0, 255);

  if (!path.startsWith(user.id + "/") || path.includes("..") || path.split("/").length !== 2)
    return { error: "Upload could not be verified. Please try again." };
  if (!(cfg.types as readonly string[]).includes(mimeType)) return { error: "This file type is not supported." };
  if (!Number.isInteger(size) || size <= 0 || size > cfg.maxBytes) return { error: "File is too large (max 10 MB)." };

  const supabase = await createClient();
  const name = path.split("/")[1];
  const { data: found } = await supabase.storage.from(cfg.id).list(user.id, { search: name, limit: 1 });
  if (!found?.some((f) => f.name === name)) return { error: "Upload could not be verified. Please try again." };

  const { data, error } = await supabase
    .from("receipts")
    .insert({
      user_id: user.id,
      file_path: path,
      original_filename: filename,
      mime_type: mimeType,
      file_size_bytes: size,
      processing_status: "manual", // OCR arrives in Stage 3
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[receipts] insert", error?.code, error?.message);
    await supabase.storage.from(cfg.id).remove([path]);
    return { error: "Could not save the receipt. Please try again." };
  }
  redirect(`/receipts/${data.id}?notice=uploaded`);
}

/** Deletes the receipt file and record. Products from it are kept (link removed). */
export async function deleteReceipt(receiptId: string) {
  await getCurrentUser();
  if (!isUUID(receiptId)) redirect("/receipts");
  const supabase = await createClient();
  const { data } = await supabase.from("receipts").select("file_path").eq("id", receiptId).maybeSingle();
  if (!data) redirect("/receipts");

  const { error } = await supabase.from("receipts").delete().eq("id", receiptId);
  if (error) {
    console.error("[receipts] delete", error.code, error.message);
    redirect(`/receipts/${receiptId}?notice=delete-failed`);
  }
  await supabase.storage.from(BUCKETS.receipts.id).remove([data.file_path]);
  redirect("/receipts?notice=deleted");
}
