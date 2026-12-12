import type { Metadata } from "next";
import Link from "next/link";
import { getAccount } from "@/lib/account";
import { listProducts } from "@/lib/products/queries";
import { buildInsights } from "@/lib/insights";
import { categoryLabel } from "@/lib/catalog";
import { STATUS_LABEL, type WarrantyStatus } from "@/lib/warranty";
import { formatDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PlusBadge, UpgradePrompt } from "@/components/plans/plan-ui";

export const metadata: Metadata = { title: "Insights" };

const COVERAGE_COLOR: Record<WarrantyStatus, string> = {
  active: "bg-emerald-500", expiring: "bg-amber-500", expired: "bg-slate-400", none: "bg-slate-200",
};

export default async function InsightsPage() {
  const account = await getAccount();
  if (!account.isPlus) {
    return (
      <>
        <PageHeader title="Insights" description="Your purchases, spending and warranty coverage at a glance." />
        <div className="max-w-3xl space-y-4">
          <UpgradePrompt title="Insights are part of ProofBox Plus" feature="insights">
            See how much you have spent per year and category, what share of your products is still under warranty,
            and which warranties end next.
          </UpgradePrompt>
        </div>
      </>
    );
  }

  const ins = buildInsights(await listProducts());
  const cur = ins.currency;
  const money = (n: number) => (cur ? formatMoney(n, cur) : "—");
  const maxYear = Math.max(1, ...ins.byYear.map((y) => y.spend));
  const maxCat = Math.max(1, ...ins.byCategory.map((c) => c.count));

  return (
    <>
      <PageHeader
        title="Insights"
        description={<span className="inline-flex items-center gap-2">Purchase history, spending and warranty coverage <PlusBadge /></span>}
      />
      {ins.total === 0 ? (
        <p className="rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted-foreground">
          Add products to see your insights. <Link href="/products/new" className="font-medium text-brand-deep hover:underline">Add product</Link>
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Products" value={String(ins.total)} />
            <Stat label="Total spent" value={money(ins.spendTotal)} note={`${ins.priced} with a price`} />
            <Stat label="Under warranty" value={`${Math.round(ins.coveredShare * 100)}%`} note={`${ins.coverage.active + ins.coverage.expiring} of ${ins.total}`} />
            <Stat label="Value under warranty" value={money(ins.valueCovered)} />
          </div>
          {ins.otherCurrencies.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Amounts are in {cur}. Products bought in {ins.otherCurrencies.join(", ")} are counted but not added to the totals (no currency conversion).
            </p>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Spending per year">
              <ul className="space-y-2.5">
                {ins.byYear.map((y) => (
                  <Bar key={y.year} label={y.year} value={`${money(y.spend)} · ${y.count} ${y.count === 1 ? "item" : "items"}`} share={y.spend / maxYear} />
                ))}
              </ul>
            </Panel>
            <Panel title="Products by category">
              <ul className="space-y-2.5">
                {ins.byCategory.map((c) => (
                  <Bar key={c.category} label={categoryLabel(c.category)} value={`${c.count} · ${money(c.spend)}`} share={c.count / maxCat} />
                ))}
              </ul>
            </Panel>
            <Panel title="Warranty coverage">
              <div className="flex h-3 overflow-hidden rounded-full bg-surface" aria-hidden>
                {(Object.keys(ins.coverage) as WarrantyStatus[]).map((s) => (
                  <span key={s} className={COVERAGE_COLOR[s]} style={{ width: `${(ins.coverage[s] / ins.total) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
                {(Object.keys(ins.coverage) as WarrantyStatus[]).map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${COVERAGE_COLOR[s]}`} /> {STATUS_LABEL[s]}: <strong>{ins.coverage[s]}</strong>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Warranties ending soon">
              {ins.expiringSoon.length === 0 ? (
                <p className="text-sm text-muted-foreground">No warranty ends in the next 30 days.</p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {ins.expiringSoon.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 py-2">
                      <Link href={`/products/${e.id}`} className="truncate font-medium text-navy hover:underline">{e.name}</Link>
                      <span className="shrink-0 text-muted-foreground">{formatDate(e.date)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-navy">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Bar({ label, value, share }: { label: string; value: string; share: number }) {
  return (
    <li>
      <div className="flex justify-between gap-3 text-sm">
        <span className="text-ink">{label}</span>
        <span className="text-muted-foreground">{value}</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-surface">
        <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, share * 100)}%` }} />
      </div>
    </li>
  );
}
