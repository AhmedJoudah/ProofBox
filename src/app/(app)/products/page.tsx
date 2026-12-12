import type { Metadata } from "next";
import Link from "next/link";
import { Box, Plus, Search, Upload } from "lucide-react";
import { listMemberOptions, listProducts, type Product } from "@/lib/products/queries";
import { getAccount } from "@/lib/account";
import { ProductUsage } from "@/components/plans/plan-ui";
import { CATEGORIES, categoryLabel } from "@/lib/catalog";
import { STATUS_LABEL, STATUS_ORDER, type WarrantyStatus } from "@/lib/warranty";
import { formatDate, formatMoney } from "@/lib/format";
import { WarrantyBadge } from "@/components/products/warranty-badge";
import { PageHeader, primaryLink, secondaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";

export const metadata: Metadata = { title: "Products" };

const SORTS = [
  { value: "purchase_desc", label: "Purchase date (newest)" },
  { value: "purchase_asc", label: "Purchase date (oldest)" },
  { value: "status", label: "Warranty status" },
  { value: "category", label: "Category" },
  { value: "name", label: "Name (A–Z)" },
] as const;

const STATUSES: WarrantyStatus[] = ["active", "expiring", "expired", "none"];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function applyFilters(all: Product[], q: string, category: string, status: string, sort: string) {
  const needle = q.toLocaleLowerCase("tr");
  let rows = all.filter((p) => {
    if (category && p.category !== category) return false;
    if (status && p.status !== status) return false;
    if (!needle) return true;
    return [p.product_name, p.brand, p.model, p.seller_name, p.invoice_number]
      .some((f) => f?.toLocaleLowerCase("tr").includes(needle));
  });
  const byDate = (a: Product, b: Product) => (a.purchase_date ?? "").localeCompare(b.purchase_date ?? "");
  rows = [...rows].sort((a, b) => {
    switch (sort) {
      case "purchase_asc":
        return byDate(a, b);
      case "status":
        return STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
          (a.warranty?.expiration_date ?? "9999").localeCompare(b.warranty?.expiration_date ?? "9999");
      case "category":
        return categoryLabel(a.category).localeCompare(categoryLabel(b.category)) || byDate(b, a);
      case "name":
        return a.product_name.localeCompare(b.product_name, "tr");
      default:
        return byDate(b, a);
    }
  });
  return rows;
}

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const category = one(sp.category);
  const status = one(sp.status);
  const sort = SORTS.some((s) => s.value === one(sp.sort)) ? one(sp.sort) : "purchase_desc";

  const member = one(sp.member);
  const [all, account] = await Promise.all([listProducts(), getAccount()]);
  const members = account.isPlus ? await listMemberOptions() : [];
  const rows = applyFilters(all, q, category, status, sort).filter((p) => !member || p.member_id === member);
  const filtered = Boolean(q || category || status || member);
  const memberName = new Map(members.map((m) => [m.value, m.label]));

  return (
    <>
      <PageHeader
        title="Products"
        description={`${all.length} registered ${all.length === 1 ? "product" : "products"}`}
        actions={
          <>
            <Link href="/receipts/new" className={secondaryLink}>
              <Upload className="size-4" /> Upload receipt
            </Link>
            <Link href="/products/new" className={primaryLink}>
              <Plus className="size-4" /> Add product
            </Link>
          </>
        }
      />

      {account.productLimit !== null && all.length > 0 && (
        <div className="mb-4">
          <ProductUsage count={account.productCount} limit={account.productLimit} />
        </div>
      )}

      {one(sp.notice) === "deleted" && (
        <div className="mb-4">
          <FormAlert kind="success">Product deleted.</FormAlert>
        </div>
      )}

      {all.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
            <Box className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No products yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add your first purchase by typing the details, or upload a receipt and register the products on it.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/receipts/new" className={secondaryLink}>
              <Upload className="size-4" /> Upload receipt
            </Link>
            <Link href="/products/new" className={primaryLink}>
              <Plus className="size-4" /> Add product
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Plain GET form: filters live in the URL, so results can be bookmarked */}
          <form method="get" className="mb-4 grid gap-2 rounded-2xl border border-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <label className="relative">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                name="q"
                defaultValue={q}
                placeholder="Search name, brand, store, invoice…"
                className="h-10 w-full rounded-lg border border-input pl-9 pr-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </label>
            <FilterSelect name="category" label="Category" value={category}
              options={[{ value: "", label: "All categories" }, ...CATEGORIES]} />
            <FilterSelect name="status" label="Warranty" value={status}
              options={[{ value: "", label: "Any warranty" }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]} />
            <FilterSelect name="sort" label="Sort by" value={sort} options={SORTS} />
            {members.length > 0 && (
              <FilterSelect name="member" label="Household member" value={member}
                options={[{ value: "", label: "Everyone" }, ...members]} />
            )}
            <div className="flex gap-2">
              <button type="submit" className="h-10 flex-1 rounded-lg bg-navy px-4 text-sm font-semibold text-white hover:bg-brand-deep">
                Apply
              </button>
              {filtered && (
                <Link href="/products" className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-brand-deep hover:bg-surface">
                  Clear
                </Link>
              )}
            </div>
          </form>

          {rows.length === 0 ? (
            <p className="rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted-foreground">
              No products match these filters.
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {rows.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-surface sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-navy">{p.product_name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {[p.brand, p.model].filter(Boolean).join(" ") || categoryLabel(p.category)}
                        {p.seller_name ? ` · ${p.seller_name}` : ""}
                        {p.member_id && memberName.has(p.member_id) ? ` · ${memberName.get(p.member_id)}` : ""}
                      </p>
                    </div>
                    <div className="hidden text-right text-sm sm:block">
                      <p className="text-ink">{formatDate(p.purchase_date)}</p>
                      <p className="text-muted-foreground">{formatMoney(p.purchase_price, p.currency)}</p>
                    </div>
                    <div className="w-28 text-right">
                      <WarrantyBadge status={p.status} />
                      {p.warranty?.expiration_date && (
                        <p className="mt-1 text-xs text-muted-foreground">until {formatDate(p.warranty.expiration_date)}</p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function FilterSelect({ name, label, value, options }: {
  name: string; label: string; value: string; options: readonly { value: string; label: string }[];
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select
        name={name}
        defaultValue={value}
        className="h-10 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
