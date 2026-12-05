/** Fixed lists used by forms, filters and the database CHECK constraints. */

export const CATEGORIES = [
  { value: "phone_tablet", label: "Phone / tablet" },
  { value: "computer", label: "Laptop / computer" },
  { value: "home_appliance", label: "Home appliance" },
  { value: "electronics", label: "Electronics" },
  { value: "automotive", label: "Automotive / car parts" },
  { value: "other", label: "Other" },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];

export function categoryLabel(value: string | null | undefined): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? "Other";
}

export function isCategory(value: string): value is Category {
  return CATEGORIES.some((c) => c.value === value);
}

export const CURRENCIES = ["TRY", "USD", "EUR", "GBP"] as const;

/** Storage buckets (must match supabase/migrations/0001_init.sql). */
export const BUCKETS = {
  receipts: { id: "receipts", maxBytes: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "application/pdf"] },
  productImages: { id: "product-images", maxBytes: 5 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
  warrantyDocs: { id: "warranty-docs", maxBytes: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "application/pdf"] },
  reports: { id: "reports", maxBytes: 10 * 1024 * 1024, types: ["application/pdf"] },
} as const;

/** Checks that a storage path belongs to the user's own folder. */
export function isOwnPath(path: string, userId: string): boolean {
  return path.startsWith(userId + "/") && !path.includes("..") && path.split("/").length === 2;
}
