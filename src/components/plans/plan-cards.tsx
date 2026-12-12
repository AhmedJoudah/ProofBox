import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { FEATURES, FREE_HIGHLIGHTS, PLUS_HIGHLIGHTS, PLUS_PRICE, type PlanId } from "@/lib/plans";

/** The two plan cards. `current` marks the user's plan; the buttons are passed in. */
export function PlanCards({
  current,
  freeAction,
  plusAction,
}: {
  current?: PlanId;
  freeAction?: React.ReactNode;
  plusAction?: React.ReactNode;
}) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card
        name="ProofBox Free"
        price="$0"
        blurb="Everything you need to keep receipts and warranties in order."
        items={FREE_HIGHLIGHTS}
        current={current === "free"}
        action={freeAction}
      />
      <Card
        name="ProofBox Plus"
        price={PLUS_PRICE}
        blurb="For households with many products and appliances to look after."
        items={PLUS_HIGHLIGHTS}
        current={current === "plus"}
        action={plusAction}
        highlight
      />
    </div>
  );
}

function Card({
  name, price, blurb, items, current, action, highlight,
}: {
  name: string; price: string; blurb: string; items: string[]; current: boolean; action?: React.ReactNode; highlight?: boolean;
}) {
  return (
    <section
      className={cn(
        "relative flex flex-col rounded-2xl border bg-white p-6 sm:p-7",
        highlight ? "border-brand shadow-[0_8px_30px_-12px_rgba(0,157,209,0.45)] ring-1 ring-brand" : "border-line"
      )}
    >
      {highlight && (
        <span className="absolute -top-3 left-6 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">
          Most complete
        </span>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-navy">{name}</h2>
        {current && (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Your plan</span>
        )}
      </div>
      <p className="mt-3">
        <span className="text-4xl font-semibold tracking-tight text-navy">{price}</span>
        <span className="text-muted-foreground"> / month</span>
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{blurb}</p>
      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {items.map((i) => (
          <li key={i} className="flex gap-2 text-ink">
            <Check className={cn("mt-0.5 size-4 shrink-0", highlight ? "text-brand" : "text-emerald-600")} />
            {i}
          </li>
        ))}
      </ul>
      {action && <div className="mt-6">{action}</div>}
    </section>
  );
}

/** Feature-by-feature comparison table. */
export function PlanComparison() {
  const cell = (v: boolean | string) =>
    v === true ? <Check className="mx-auto size-4 text-brand" aria-label="Included" />
      : v === false ? <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label="Not included" />
      : <span className="text-ink">{v}</span>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface/60 text-left">
            <th className="px-4 py-3 font-semibold text-navy">Feature</th>
            <th className="w-44 px-4 py-3 text-center font-semibold text-navy">Free</th>
            <th className="w-56 px-4 py-3 text-center font-semibold text-brand-deep">Plus</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {FEATURES.map((f) => (
            <tr key={f.label}>
              <td className="px-4 py-3 text-ink">{f.label}</td>
              <td className="px-4 py-3 text-center">{cell(f.free)}</td>
              <td className="px-4 py-3 text-center">{cell(f.plus)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
