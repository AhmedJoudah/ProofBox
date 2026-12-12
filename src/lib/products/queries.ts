import "server-only";
import { createClient } from "@/lib/supabase/server";
import { warrantyStatus, type WarrantyStatus } from "@/lib/warranty";
import type { ProductValues } from "./input";

export type Warranty = {
  start_date: string | null;
  duration_months: number | null;
  expiration_date: string | null;
  provider: string | null;
  terms: string | null;
  document_path: string | null;
};

export type Product = {
  id: string;
  product_name: string;
  brand: string | null;
  model: string | null;
  category: string;
  purchase_date: string | null;
  purchase_price: number | null;
  currency: string;
  seller_name: string | null;
  invoice_number: string | null;
  description: string | null;
  image_path: string | null;
  receipt_id: string | null;
  member_id: string | null;
  created_at: string;
  updated_at: string;
  warranty: Warranty | null;
  status: WarrantyStatus;
};

const COLUMNS =
  "id, product_name, brand, model, category, purchase_date, purchase_price, currency, seller_name, " +
  "invoice_number, description, image_path, receipt_id, member_id, created_at, updated_at, " +
  "warranties(start_date, duration_months, expiration_date, provider, terms, document_path)";

type Row = Omit<Product, "warranty" | "status"> & { warranties: Warranty | Warranty[] | null };

function toProduct(row: Row): Product {
  // one-to-one relation: Supabase may return an object or a one-item array
  const w = Array.isArray(row.warranties) ? (row.warranties[0] ?? null) : row.warranties;
  const { warranties: _omit, ...rest } = row;
  void _omit;
  return {
    ...rest,
    purchase_price: rest.purchase_price === null ? null : Number(rest.purchase_price),
    warranty: w,
    status: warrantyStatus(w?.expiration_date),
  };
}

/** All products of the logged-in user (RLS limits the rows to their own). */
export async function listProducts(): Promise<Product[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error("Could not load products.");
  return (data as unknown as Row[]).map(toProduct);
}

export async function getProduct(id: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select(COLUMNS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toProduct(data as unknown as Row);
}

export async function listProductsForReceipt(receiptId: string): Promise<Product[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(COLUMNS)
    .eq("receipt_id", receiptId)
    .order("created_at", { ascending: true });
  return ((data ?? []) as unknown as Row[]).map(toProduct);
}

/** Household members of the logged-in user, as select options (Plus feature). */
export async function listMemberOptions(): Promise<{ value: string; label: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("household_members").select("id, name").order("name");
  return (data ?? []).map((m) => ({ value: m.id as string, label: m.name as string }));
}

/** Short-lived private link to a stored file (only works for the owner). */
export async function signedUrl(bucket: string, path: string | null, seconds = 600): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

/** Product -> form values for the edit page. */
export function toFormValues(p: Product): ProductValues {
  return {
    product_name: p.product_name,
    brand: p.brand ?? "",
    model: p.model ?? "",
    category: p.category,
    purchase_date: p.purchase_date ?? "",
    purchase_price: p.purchase_price === null ? "" : String(p.purchase_price),
    currency: p.currency,
    seller_name: p.seller_name ?? "",
    invoice_number: p.invoice_number ?? "",
    description: p.description ?? "",
    image_path: p.image_path ?? "",
    receipt_id: p.receipt_id ?? "",
    member_id: p.member_id ?? "",
    warranty_start: p.warranty?.start_date ?? "",
    warranty_months: p.warranty?.duration_months ? String(p.warranty.duration_months) : "",
    warranty_expiration: p.warranty?.expiration_date ?? "",
    warranty_provider: p.warranty?.provider ?? "",
    warranty_terms: p.warranty?.terms ?? "",
    warranty_document_path: p.warranty?.document_path ?? "",
  };
}
