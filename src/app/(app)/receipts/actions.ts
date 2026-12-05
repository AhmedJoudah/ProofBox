"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BUCKETS } from "@/lib/catalog";
import { isUUID } from "@/lib/parse";
import { PRODUCT_FIELDS, parseProduct, type ProductValues } from "@/lib/products/input";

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
      processing_status: "pending", // OCR runs next on the scan page
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[receipts] insert", error?.code, error?.message);
    await supabase.storage.from(cfg.id).remove([path]);
    return { error: "Could not save the receipt. Please try again." };
  }
  redirect(`/receipts/${data.id}/scan`);
}

const MAX_OCR_TEXT = 100_000;

/** Stores the recognised text (or a failed status) on the receipt. */
export async function saveOcrResult(
  receiptId: string,
  result: { text: string; ok: boolean }
): Promise<{ error?: string }> {
  await getCurrentUser();
  if (!isUUID(receiptId)) return { error: "Receipt not found." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("receipts")
    .update({
      extracted_text: typeof result.text === "string" ? result.text.slice(0, MAX_OCR_TEXT) : null,
      processing_status: result.ok ? "processed" : "failed",
    })
    .eq("id", receiptId);
  if (error) {
    console.error("[receipts] ocr save", error.code, error.message);
    return { error: "Could not save the scan result." };
  }
  return {};
}

const MAX_ITEMS = 50;

/**
 * Saves the products the user selected and checked on the review screen.
 * Each one is validated exactly like the manual product form.
 */
export async function createProductsFromReceipt(
  receiptId: string,
  items: ProductValues[]
): Promise<{ error: string } | void> {
  const user = await getCurrentUser();
  if (!isUUID(receiptId)) return { error: "Receipt not found." };
  if (!Array.isArray(items) || items.length === 0) return { error: "Select at least one product to save." };
  if (items.length > MAX_ITEMS) return { error: `You can save at most ${MAX_ITEMS} products at once.` };

  const supabase = await createClient();
  const { data: receipt } = await supabase.from("receipts").select("id").eq("id", receiptId).maybeSingle();
  if (!receipt) return { error: "Receipt not found." };

  // validate everything before saving anything
  const parsed = [];
  for (let i = 0; i < items.length; i++) {
    const clean: ProductValues = {};
    for (const key of PRODUCT_FIELDS) {
      const v = items[i]?.[key];
      clean[key] = typeof v === "string" ? v.trim() : "";
    }
    clean.receipt_id = receiptId;
    clean.image_path = "";
    const p = parseProduct(clean, user.id);
    if (!p.ok) return { error: `Product ${i + 1}: ${p.error}` };
    parsed.push(p);
  }

  const created: string[] = [];
  for (const p of parsed) {
    const { data, error } = await supabase
      .from("products")
      .insert({ ...p.product, user_id: user.id })
      .select("id")
      .single();
    let ok = Boolean(data) && !error;
    if (ok && p.warranty) {
      const { error: wErr } = await supabase
        .from("warranties")
        .insert({ ...p.warranty, product_id: data!.id, user_id: user.id });
      ok = !wErr;
      if (wErr) console.error("[warranties] insert", wErr.code, wErr.message);
    }
    if (data) created.push(data.id);
    if (!ok) {
      console.error("[products] bulk insert", error?.code, error?.message);
      if (created.length) await supabase.from("products").delete().in("id", created); // all or nothing
      return { error: "Could not save the products. Please try again." };
    }
  }

  redirect(`/receipts/${receiptId}?notice=saved-${created.length}`);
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
