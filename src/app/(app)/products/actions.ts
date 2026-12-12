"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BUCKETS } from "@/lib/catalog";
import { isUUID } from "@/lib/parse";
import { parseProduct, readValues, type ProductValues } from "@/lib/products/input";
import { planErrorMessage } from "@/lib/plans";

export type ProductFormState = { error?: string; upgrade?: boolean; values?: ProductValues };

const GENERIC = "Could not save the product. Please try again.";

/** "Belongs to" is sent only by Plus forms; when absent the stored value is left as it is. */
function memberPatch(form: FormData): { member_id?: string | null } | { error: string } {
  if (!form.has("member_id")) return {};
  const v = String(form.get("member_id") ?? "").trim();
  if (!v) return { member_id: null };
  return isUUID(v) ? { member_id: v } : { error: "Choose a household member from the list." };
}

export async function createProduct(_prev: ProductFormState, form: FormData): Promise<ProductFormState> {
  const user = await getCurrentUser();
  const values = readValues(form);
  const parsed = parseProduct(values, user.id);
  if (!parsed.ok) return { error: parsed.error, values };
  const member = memberPatch(form);
  if ("error" in member) return { error: member.error, values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert({ ...parsed.product, ...member, user_id: user.id })
    .select("id")
    .single();
  if (error || !data) {
    const plan = planErrorMessage(error);
    if (plan) return { error: plan, upgrade: true, values };
    console.error("[products] insert", error?.code, error?.message);
    return { error: parsed.product.receipt_id ? "Linked receipt not found." : GENERIC, values };
  }

  if (parsed.warranty) {
    const { error: wErr } = await supabase
      .from("warranties")
      .insert({ ...parsed.warranty, product_id: data.id, user_id: user.id });
    if (wErr) {
      console.error("[warranties] insert", wErr.code, wErr.message);
      await supabase.from("products").delete().eq("id", data.id); // undo half-saved product
      return { error: GENERIC, values };
    }
  }

  if (parsed.product.receipt_id) redirect(`/receipts/${parsed.product.receipt_id}?notice=added`);
  redirect(`/products/${data.id}?notice=created`);
}

export async function updateProduct(
  productId: string,
  _prev: ProductFormState,
  form: FormData
): Promise<ProductFormState> {
  const user = await getCurrentUser();
  if (!isUUID(productId)) return { error: "Product not found." };
  const values = readValues(form);
  const parsed = parseProduct(values, user.id);
  if (!parsed.ok) return { error: parsed.error, values };

  const supabase = await createClient();
  const { data: old } = await supabase
    .from("products")
    .select("image_path, warranties(document_path)")
    .eq("id", productId)
    .maybeSingle();
  if (!old) return { error: "Product not found.", values };
  const oldDoc = firstDocPath(old.warranties);

  const member = memberPatch(form);
  if ("error" in member) return { error: member.error, values };
  const { error } = await supabase.from("products").update({ ...parsed.product, ...member }).eq("id", productId);
  if (error) {
    const plan = planErrorMessage(error);
    if (plan) return { error: plan, upgrade: true, values };
    console.error("[products] update", error.code, error.message);
    return { error: GENERIC, values };
  }

  if (parsed.warranty) {
    const { error: wErr } = await supabase
      .from("warranties")
      .upsert({ ...parsed.warranty, product_id: productId, user_id: user.id }, { onConflict: "product_id" });
    if (wErr) {
      console.error("[warranties] upsert", wErr.code, wErr.message);
      return { error: "Product saved, but the warranty could not be saved. Please try again.", values };
    }
  } else {
    await supabase.from("warranties").delete().eq("product_id", productId);
  }

  // photo replaced or removed: delete the old file
  if (old.image_path && old.image_path !== parsed.product.image_path) {
    await supabase.storage.from(BUCKETS.productImages.id).remove([old.image_path]);
  }
  if (oldDoc && oldDoc !== (parsed.warranty?.document_path ?? null)) {
    await supabase.storage.from(BUCKETS.warrantyDocs.id).remove([oldDoc]);
  }

  redirect(`/products/${productId}?notice=updated`);
}

function firstDocPath(w: unknown): string | null {
  const row = (Array.isArray(w) ? w[0] : w) as { document_path?: string | null } | null | undefined;
  return row?.document_path ?? null;
}

export async function deleteProduct(productId: string) {
  await getCurrentUser();
  if (!isUUID(productId)) redirect("/products");

  const supabase = await createClient();
  const { data: old } = await supabase
    .from("products")
    .select("image_path, warranties(document_path), claim_reports(generated_file_path)")
    .eq("id", productId)
    .maybeSingle();
  if (!old) redirect("/products");

  const { error } = await supabase.from("products").delete().eq("id", productId);
  if (error) {
    console.error("[products] delete", error.code, error.message);
    redirect(`/products/${productId}?notice=delete-failed`);
  }
  // remove the files that belonged to the product (rows were removed by ON DELETE CASCADE)
  if (old.image_path) await supabase.storage.from(BUCKETS.productImages.id).remove([old.image_path]);
  const doc = firstDocPath(old.warranties);
  if (doc) await supabase.storage.from(BUCKETS.warrantyDocs.id).remove([doc]);
  const reports = ((old.claim_reports ?? []) as { generated_file_path: string | null }[])
    .map((r) => r.generated_file_path)
    .filter((p): p is string => Boolean(p));
  if (reports.length) await supabase.storage.from(BUCKETS.reports.id).remove(reports);

  redirect("/products?notice=deleted");
}
