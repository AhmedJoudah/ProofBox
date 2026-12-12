import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInsights, type InsightProduct } from "../src/lib/insights.ts";

const p = (o: Partial<InsightProduct>): InsightProduct => ({
  id: Math.random().toString(36), product_name: "x", category: "other", purchase_date: null,
  purchase_price: null, currency: "TRY", status: "none", warranty: null, ...o,
});

test("totals, years, categories and coverage", () => {
  const ins = buildInsights([
    p({ category: "computer", purchase_date: "2025-03-01", purchase_price: 30000, status: "active" }),
    p({ category: "computer", purchase_date: "2026-01-10", purchase_price: 20000, status: "expiring",
        warranty: { expiration_date: "2026-12-30" }, product_name: "Laptop" }),
    p({ category: "phone_tablet", purchase_date: "2026-05-05", purchase_price: 15000, status: "expired" }),
    p({ category: "other", purchase_price: null }),
    p({ category: "other", purchase_price: 100, currency: "USD", status: "active" }),
  ]);
  assert.equal(ins.total, 5);
  assert.equal(ins.currency, "TRY");
  assert.deepEqual(ins.otherCurrencies, ["USD"]);
  assert.equal(ins.spendTotal, 65000);           // USD item not added (no conversion)
  assert.equal(ins.priced, 3);
  assert.deepEqual(ins.byYear.map((y) => [y.year, y.spend]), [["2026", 35000], ["2025", 30000], ["Unknown", 0]]);
  assert.equal(ins.byCategory[0].category, "computer");
  assert.deepEqual(ins.coverage, { active: 2, expiring: 1, expired: 1, none: 1 });
  assert.equal(ins.coveredShare, 3 / 5);
  assert.equal(ins.valueCovered, 50000);
  assert.deepEqual(ins.expiringSoon.map((e) => e.name), ["Laptop"]);
});

test("no products", () => {
  const ins = buildInsights([]);
  assert.equal(ins.total, 0);
  assert.equal(ins.currency, null);
  assert.equal(ins.coveredShare, 0);
});
