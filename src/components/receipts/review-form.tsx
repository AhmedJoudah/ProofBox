"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import type { ExtractedReceipt } from "@/lib/ocr/extract";
import type { ProductValues } from "@/lib/products/input";
import { CATEGORIES, CURRENCIES } from "@/lib/catalog";
import { createProductsFromReceipt } from "@/app/(app)/receipts/actions";
import { FormAlert } from "@/components/auth/form-parts";
import { cn } from "@/lib/utils";

type Row = {
  key: number;
  selected: boolean;
  product_name: string;
  brand: string;
  model: string;
  category: string;
  purchase_price: string;
  warranty_months: string;
  description: string;
  fromReceipt: boolean;
  source?: string;
};

const input =
  "h-9 w-full rounded-md border border-input bg-white px-2 text-sm text-ink outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function Found({ found }: { found: boolean }) {
  return found ? (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-deep">
      <Sparkles className="size-3" /> from receipt
    </span>
  ) : (
    <span className="text-[11px] font-medium text-amber-700">not found – fill in if known</span>
  );
}

function Labelled({ label, found, children }: { label: string; found?: boolean; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-navy">{label}</span>
        {found !== undefined && <Found found={found} />}
      </span>
      {children}
    </label>
  );
}

/**
 * Review screen after OCR: every value is editable, nothing is saved until the
 * user confirms. Each detected item can be ticked or unticked.
 */
export function ReviewForm({ receiptId, extracted }: { receiptId: string; extracted: ExtractedReceipt }) {
  const [shared, setShared] = useState({
    seller_name: extracted.storeName ?? "",
    purchase_date: extracted.purchaseDate ?? "",
    invoice_number: extracted.invoiceNumber ?? extracted.receiptNumber ?? "",
    currency: extracted.currency ?? "TRY",
    warranty_provider: "",
  });
  const months = extracted.warrantyMonths ? String(extracted.warrantyMonths) : "";
  const [rows, setRows] = useState<Row[]>(() => {
    const fromItems = extracted.items.map((it, i) => {
      const multi = it.quantity !== null && it.quantity > 1;
      const price = multi ? it.unitPrice : it.lineTotal;
      return {
        key: i,
        selected: true,
        product_name: it.name,
        brand: it.brand ?? "",
        model: it.model ?? "",
        category: it.category ?? "other",
        purchase_price: price !== null ? price.toFixed(2) : "",
        warranty_months: months,
        description: multi ? `Quantity on receipt: ${it.quantity} (line total ${it.lineTotal?.toFixed(2)})` : "",
        fromReceipt: true,
        source: it.sourceLine,
      };
    });
    return fromItems.length
      ? fromItems
      : [{ key: 0, selected: true, product_name: "", brand: "", model: "", category: "other", purchase_price: "", warranty_months: months, description: "", fromReceipt: false }];
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const selectedCount = rows.filter((r) => r.selected).length;

  function save() {
    setError(null);
    const chosen = rows.filter((r) => r.selected);
    if (!chosen.length) return setError("Tick at least one product to save.");
    const missing = chosen.findIndex((r) => !r.product_name.trim());
    if (missing >= 0) return setError(`Product ${missing + 1}: enter the product name.`);

    const payload: ProductValues[] = chosen.map((r) => ({
      product_name: r.product_name,
      brand: r.brand,
      model: r.model,
      category: r.category,
      purchase_price: r.purchase_price,
      description: r.description,
      warranty_months: r.warranty_months,
      warranty_provider: r.warranty_months ? shared.warranty_provider : "",
      seller_name: shared.seller_name,
      purchase_date: shared.purchase_date,
      invoice_number: shared.invoice_number,
      currency: shared.currency,
    }));
    start(async () => {
      const res = await createProductsFromReceipt(receiptId, payload);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold">Purchase details</h2>
        <p className="mt-1 text-sm text-muted-foreground">Check what was read and correct anything that is wrong.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Labelled label="Store / seller" found={Boolean(extracted.storeName)}>
            <input className={input} value={shared.seller_name} maxLength={200}
              onChange={(e) => setShared({ ...shared, seller_name: e.target.value })} />
          </Labelled>
          <Labelled label="Purchase date" found={Boolean(extracted.purchaseDate)}>
            <input type="date" className={input} value={shared.purchase_date}
              onChange={(e) => setShared({ ...shared, purchase_date: e.target.value })} />
          </Labelled>
          <Labelled label="Invoice / receipt number" found={Boolean(extracted.invoiceNumber || extracted.receiptNumber)}>
            <input className={input} value={shared.invoice_number} maxLength={100}
              onChange={(e) => setShared({ ...shared, invoice_number: e.target.value })} />
          </Labelled>
          <Labelled label="Currency" found={Boolean(extracted.currency)}>
            <select className={input} value={shared.currency}
              onChange={(e) => setShared({ ...shared, currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Labelled>
          <Labelled label="Warranty provider (optional)">
            <input className={input} value={shared.warranty_provider} maxLength={200} placeholder="e.g. manufacturer"
              onChange={(e) => setShared({ ...shared, warranty_provider: e.target.value })} />
          </Labelled>
          {extracted.total !== null && (
            <div className="space-y-1">
              <span className="text-sm font-medium text-navy">Receipt total</span>
              <p className="flex h-9 items-center text-sm">
                {extracted.total.toFixed(2)} {extracted.currency ?? ""}
                <span className="ml-2 text-[11px] text-muted-foreground">(for checking, not saved)</span>
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Products</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {extracted.items.length
                ? `${extracted.items.length} item${extracted.items.length === 1 ? "" : "s"} found. Untick the ones you don't want to track.`
                : "No items could be recognised. Enter the product(s) yourself."}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setRows((rs) => [...rs, { key: Math.max(-1, ...rs.map((r) => r.key)) + 1, selected: true, product_name: "", brand: "", model: "", category: "other", purchase_price: "", warranty_months: months, description: "", fromReceipt: false }])
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-navy hover:bg-surface"
          >
            <Plus className="size-4" /> Add row
          </button>
        </div>

        <ul className="mt-4 space-y-3">
          {rows.map((r, i) => (
            <li key={r.key} className={cn("rounded-xl border p-4 transition-colors", r.selected ? "border-brand-soft bg-white" : "border-line bg-surface opacity-70")}>
              <div className="flex items-start gap-3">
                <label className="mt-1 flex items-center">
                  <input
                    type="checkbox"
                    checked={r.selected}
                    onChange={(e) => update(r.key, { selected: e.target.checked })}
                    className="size-4 accent-[#009DD1]"
                    aria-label={`Save product ${i + 1}`}
                  />
                </label>
                <div className="grid flex-1 gap-3 sm:grid-cols-6">
                  <div className="sm:col-span-3">
                    <Labelled label={`Product ${i + 1} name *`}>
                      <input className={input} value={r.product_name} maxLength={200}
                        onChange={(e) => update(r.key, { product_name: e.target.value })} />
                    </Labelled>
                  </div>
                  <div className="sm:col-span-3">
                    <Labelled label="Category">
                      <select className={input} value={r.category} onChange={(e) => update(r.key, { category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </Labelled>
                  </div>
                  <div className="sm:col-span-2">
                    <Labelled label="Brand">
                      <input className={input} value={r.brand} maxLength={100} onChange={(e) => update(r.key, { brand: e.target.value })} />
                    </Labelled>
                  </div>
                  <div className="sm:col-span-2">
                    <Labelled label="Model">
                      <input className={input} value={r.model} maxLength={100} onChange={(e) => update(r.key, { model: e.target.value })} />
                    </Labelled>
                  </div>
                  <div className="sm:col-span-1">
                    <Labelled label="Price">
                      <input className={input} inputMode="decimal" value={r.purchase_price}
                        onChange={(e) => update(r.key, { purchase_price: e.target.value })} />
                    </Labelled>
                  </div>
                  <div className="sm:col-span-1">
                    <Labelled label="Warranty (months)">
                      <input className={input} type="number" min={1} max={600} value={r.warranty_months}
                        onChange={(e) => update(r.key, { warranty_months: e.target.value })} />
                    </Labelled>
                  </div>
                  {r.description && (
                    <p className="text-xs text-muted-foreground sm:col-span-6">{r.description}</p>
                  )}
                  {r.source && (
                    <p className="truncate font-mono text-[11px] text-muted-foreground sm:col-span-6" title={r.source}>
                      Read from: {r.source}
                    </p>
                  )}
                </div>
                {!r.fromReceipt && rows.length > 1 && (
                  <button type="button" aria-label="Remove row" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-700">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {extracted.warrantyMonths && (
          <p className="mt-3 text-xs text-muted-foreground">
            The receipt mentions a warranty of {extracted.warrantyMonths} months; it was filled in for every product. Change it where it does not apply.
          </p>
        )}
      </section>

      {error && <FormAlert kind="error">{error}</FormAlert>}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={pending || selectedCount === 0}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-6 text-[15px] font-semibold text-white hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          {pending ? "Saving…" : `Save ${selectedCount} product${selectedCount === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
