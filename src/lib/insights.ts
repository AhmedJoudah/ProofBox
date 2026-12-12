/**
 * Purchase, category and warranty-coverage figures (ProofBox Plus "Insights").
 * Pure function over the user's own products; amounts are kept per currency
 * and never converted (no exchange rates are stored).
 */
import type { WarrantyStatus } from "./warranty.ts";

export type InsightProduct = {
  id: string;
  product_name: string;
  category: string;
  purchase_date: string | null;
  purchase_price: number | null;
  currency: string;
  status: WarrantyStatus;
  warranty: { expiration_date: string | null } | null;
};

export type Insights = {
  total: number;
  currency: string | null; // main currency (most products); figures below use it
  otherCurrencies: string[];
  spendTotal: number;
  priced: number; // products with a price in the main currency
  byYear: { year: string; count: number; spend: number }[];
  byCategory: { category: string; count: number; spend: number }[];
  coverage: Record<WarrantyStatus, number>;
  coveredShare: number; // 0..1, active + expiring
  valueCovered: number; // price of products still under warranty (main currency)
  expiringSoon: { id: string; name: string; date: string }[];
};

export function buildInsights(products: InsightProduct[]): Insights {
  const perCur = new Map<string, number>();
  for (const p of products) perCur.set(p.currency, (perCur.get(p.currency) ?? 0) + 1);
  const currency = [...perCur.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const inCur = (p: InsightProduct) => p.currency === currency && p.purchase_price !== null;

  const years = new Map<string, { count: number; spend: number }>();
  const cats = new Map<string, { count: number; spend: number }>();
  const coverage: Record<WarrantyStatus, number> = { active: 0, expiring: 0, expired: 0, none: 0 };
  let spendTotal = 0, priced = 0, valueCovered = 0;

  for (const p of products) {
    const price = inCur(p) ? Number(p.purchase_price) : 0;
    if (inCur(p)) { spendTotal += price; priced++; }
    const y = p.purchase_date?.slice(0, 4) ?? "Unknown";
    const ye = years.get(y) ?? { count: 0, spend: 0 };
    years.set(y, { count: ye.count + 1, spend: ye.spend + price });
    const c = cats.get(p.category) ?? { count: 0, spend: 0 };
    cats.set(p.category, { count: c.count + 1, spend: c.spend + price });
    coverage[p.status]++;
    if (p.status === "active" || p.status === "expiring") valueCovered += price;
  }

  const expiringSoon = products
    .filter((p) => p.status === "expiring" && p.warranty?.expiration_date)
    .map((p) => ({ id: p.id, name: p.product_name, date: p.warranty!.expiration_date! }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  return {
    total: products.length,
    currency,
    otherCurrencies: [...perCur.keys()].filter((c) => c !== currency),
    spendTotal: Math.round(spendTotal * 100) / 100,
    priced,
    byYear: [...years.entries()]
      .map(([year, v]) => ({ year, ...v }))
      .sort((a, b) => (a.year === "Unknown" ? 1 : b.year === "Unknown" ? -1 : b.year.localeCompare(a.year))),
    byCategory: [...cats.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.count - a.count),
    coverage,
    coveredShare: products.length ? (coverage.active + coverage.expiring) / products.length : 0,
    valueCovered: Math.round(valueCovered * 100) / 100,
    expiringSoon,
  };
}
