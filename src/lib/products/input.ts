import "server-only";
import { CURRENCIES, isCategory, isOwnPath } from "@/lib/catalog";
import { isUUID, parseAmount, parseISODate } from "@/lib/parse";
import { addMonthsISO, todayISO } from "@/lib/warranty";

/** Form field names shared by the product form and the server actions. */
export const PRODUCT_FIELDS = [
  "product_name", "brand", "model", "category", "purchase_date", "purchase_price",
  "currency", "seller_name", "invoice_number", "description", "image_path", "receipt_id",
  "warranty_start", "warranty_months", "warranty_expiration", "warranty_provider", "warranty_terms",
  "warranty_document_path", "member_id",
] as const;

export type ProductValues = Partial<Record<(typeof PRODUCT_FIELDS)[number], string>>;

export type ProductRow = {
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
};

export type WarrantyRow = {
  start_date: string | null;
  duration_months: number | null;
  expiration_date: string | null;
  provider: string | null;
  terms: string | null;
  document_path: string | null;
};

type Parsed =
  | { ok: true; product: ProductRow; warranty: WarrantyRow | null }
  | { ok: false; error: string };

export function readValues(form: FormData): ProductValues {
  const values: ProductValues = {};
  for (const key of PRODUCT_FIELDS) {
    const v = form.get(key);
    values[key] = typeof v === "string" ? v.trim() : "";
  }
  return values;
}

const opt = (v: string | undefined) => (v ? v : null);

function tooLong(v: string | undefined, max: number) {
  return (v?.length ?? 0) > max;
}

/** Validates the product form on the server. Never trusts the browser's checks. */
export function parseProduct(v: ProductValues, userId: string): Parsed {
  const name = v.product_name ?? "";
  if (!name) return { ok: false, error: "Enter the product name." };
  if (tooLong(name, 200)) return { ok: false, error: "Product name is too long (max 200 characters)." };
  if (tooLong(v.brand, 100) || tooLong(v.model, 100))
    return { ok: false, error: "Brand and model can have at most 100 characters." };
  if (tooLong(v.seller_name, 200)) return { ok: false, error: "Store name is too long (max 200 characters)." };
  if (tooLong(v.invoice_number, 100)) return { ok: false, error: "Invoice number is too long (max 100 characters)." };
  if (tooLong(v.description, 2000)) return { ok: false, error: "Notes are too long (max 2000 characters)." };

  const category = v.category || "other";
  if (!isCategory(category)) return { ok: false, error: "Choose a category from the list." };

  let purchaseDate: string | null = null;
  if (v.purchase_date) {
    purchaseDate = parseISODate(v.purchase_date);
    if (!purchaseDate) return { ok: false, error: "Purchase date is not a valid date." };
    if (purchaseDate > todayISO()) return { ok: false, error: "Purchase date cannot be in the future." };
  }

  let price: number | null = null;
  if (v.purchase_price) {
    price = parseAmount(v.purchase_price);
    if (price === null || price < 0 || price > 9_999_999_999)
      return { ok: false, error: "Price must be a number, for example 1499.90 or 1.499,90." };
  }

  const currency = v.currency || "TRY";
  if (!(CURRENCIES as readonly string[]).includes(currency))
    return { ok: false, error: "Choose a currency from the list." };

  const imagePath = v.image_path || null;
  if (imagePath && !isOwnPath(imagePath, userId))
    return { ok: false, error: "The product photo could not be attached. Please upload it again." };

  const docPath = v.warranty_document_path || null;
  if (docPath && !isOwnPath(docPath, userId))
    return { ok: false, error: "The warranty document could not be attached. Please upload it again." };

  const receiptId = v.receipt_id || null;
  if (receiptId && !isUUID(receiptId)) return { ok: false, error: "Linked receipt not found." };

  // ---- warranty ----
  const hasAnyWarranty =
    v.warranty_start || v.warranty_months || v.warranty_expiration || v.warranty_provider || v.warranty_terms || docPath;
  let warranty: WarrantyRow | null = null;

  if (hasAnyWarranty) {
    if (tooLong(v.warranty_provider, 200)) return { ok: false, error: "Warranty provider is too long." };
    if (tooLong(v.warranty_terms, 5000)) return { ok: false, error: "Warranty notes are too long." };

    let start: string | null = null;
    if (v.warranty_start) {
      start = parseISODate(v.warranty_start);
      if (!start) return { ok: false, error: "Warranty start date is not a valid date." };
    }

    let months: number | null = null;
    if (v.warranty_months) {
      months = Number(v.warranty_months);
      if (!Number.isInteger(months) || months < 1 || months > 600)
        return { ok: false, error: "Warranty length must be a whole number of months (1–600)." };
    }

    let expiration: string | null = null;
    if (months !== null) {
      start = start ?? purchaseDate;
      if (!start)
        return { ok: false, error: "To calculate the warranty end, enter the warranty start date or the purchase date." };
      expiration = addMonthsISO(start, months); // the database trigger calculates the same value
    } else if (v.warranty_expiration) {
      expiration = parseISODate(v.warranty_expiration);
      if (!expiration) return { ok: false, error: "Warranty end date is not a valid date." };
    }
    if (start && expiration && expiration < start)
      return { ok: false, error: "Warranty end date cannot be before its start date." };

    warranty = {
      start_date: start,
      duration_months: months,
      expiration_date: expiration,
      provider: opt(v.warranty_provider),
      terms: opt(v.warranty_terms),
      document_path: docPath,
    };
  }

  return {
    ok: true,
    product: {
      product_name: name,
      brand: opt(v.brand),
      model: opt(v.model),
      category,
      purchase_date: purchaseDate,
      purchase_price: price,
      currency,
      seller_name: opt(v.seller_name),
      invoice_number: opt(v.invoice_number),
      description: opt(v.description),
      image_path: imagePath,
      receipt_id: receiptId,
    },
    warranty,
  };
}
