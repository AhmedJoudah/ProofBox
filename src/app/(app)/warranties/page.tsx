import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, Plus, ShieldCheck } from "lucide-react";
import { listProducts } from "@/lib/products/queries";
import { categoryLabel } from "@/lib/catalog";
import { STATUS_LABEL, daysBetween, todayISO, type WarrantyStatus } from "@/lib/warranty";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { WarrantyBadge } from "@/components/products/warranty-badge";
import { PageHeader, primaryLink } from "@/components/page-header";

export const metadata: Metadata = { title: "Warranties" };

const TABS: { value: "" | WarrantyStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "expiring", label: STATUS_LABEL.expiring },
  { value: "active", label: STATUS_LABEL.active },
  { value: "expired", label: STATUS_LABEL.expired },
];

function daysText(days: number) {
  if (days > 0) return `${days} day${days === 1 ? "" : "s"} left`;
  if (days === 0) return "Ends today";
  return `Ended ${-days} day${days === -1 ? "" : "s"} ago`;
}

export default async function WarrantiesPage({ searchParams }: PageProps<"/warranties">) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const tab = TABS.find((t) => t.value === raw)?.value ?? "";

  const today = todayISO();
  const all = (await listProducts()).filter((p) => p.warranty?.expiration_date);
  const counts = { expiring: 0, active: 0, expired: 0 } as Record<string, number>;
  for (const p of all) counts[p.status] = (counts[p.status] ?? 0) + 1;

  // soonest end first; expired ones last, most recently ended first
  const rows = all
    .filter((p) => !tab || p.status === tab)
    .map((p) => ({ p, end: p.warranty!.expiration_date!, days: daysBetween(today, p.warranty!.expiration_date!) }))
    .sort((a, b) => {
      if ((a.days < 0) !== (b.days < 0)) return a.days < 0 ? 1 : -1;
      return a.days < 0 ? b.days - a.days : a.days - b.days;
    });

  return (
    <>
      <PageHeader
        title="Warranties"
        description="Every product with a known warranty end date, most urgent first."
        actions={
          <Link href="/products/new" className={primaryLink}>
            <Plus className="size-4" /> Add product
          </Link>
        }
      />

      <nav aria-label="Warranty status" className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
        {TABS.map((t) => {
          const active = t.value === tab;
          const n = t.value ? counts[t.value] ?? 0 : all.length;
          return (
            <Link
              key={t.value || "all"}
              href={t.value ? `/warranties?status=${t.value}` : "/warranties"}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium",
                active ? "bg-brand-light text-brand-deep" : "text-ink/75 hover:bg-surface"
              )}
            >
              {t.label}
              <span className="rounded-full bg-surface px-2 text-xs text-ink/70">{n}</span>
            </Link>
          );
        })}
      </nav>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
            <ShieldCheck className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">
            {all.length === 0 ? "No warranties yet" : "Nothing in this group"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {all.length === 0
              ? "Add a warranty length or end date to a product and it will show up here."
              : "No warranty has this status right now."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map(({ p, end, days }) => (
            <li key={p.id}>
              <Link href={`/products/${p.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-surface sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-medium text-navy">
                    {p.product_name}
                    {p.warranty?.document_path && (
                      <FileCheck2 className="size-4 shrink-0 text-brand-deep" aria-label="Document attached" />
                    )}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.warranty?.provider || [p.brand, p.model].filter(Boolean).join(" ") || categoryLabel(p.category)}
                  </p>
                </div>
                <div className="hidden text-right text-sm sm:block">
                  <p className="text-ink">until {formatDate(end)}</p>
                  <p className={cn(days < 0 ? "text-muted-foreground" : days <= 30 ? "font-medium text-amber-700" : "text-muted-foreground")}>
                    {daysText(days)}
                  </p>
                </div>
                <div className="w-28 text-right">
                  <WarrantyBadge status={p.status} />
                  <p className="mt-1 text-xs text-muted-foreground sm:hidden">{daysText(days)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
