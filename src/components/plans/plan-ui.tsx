import Link from "next/link";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { PLUS_PRICE } from "@/lib/plans";

/** Small "Plus" mark: on the account of a subscriber, and next to Plus-only features. */
export function PlusBadge({ className, label = "Plus" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-deep",
        className
      )}
    >
      <Sparkles className="size-3" /> {label}
    </span>
  );
}

/** Calm, one-box upgrade prompt shown where a Free limit is reached. */
export function UpgradePrompt({
  title,
  children,
  feature,
  compact,
}: {
  title: string;
  children?: React.ReactNode;
  feature?: string;
  compact?: boolean;
}) {
  const href = feature ? `/plans?feature=${encodeURIComponent(feature)}` : "/plans";
  return (
    <div className={cn("rounded-2xl border border-brand/30 bg-brand-light/50", compact ? "p-4" : "p-5 sm:p-6")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-xl">
          <PlusBadge label="ProofBox Plus" />
          <h2 className="mt-2 text-base font-semibold text-navy">{title}</h2>
          {children && <div className="mt-1 text-sm text-ink/80">{children}</div>}
        </div>
        <Link
          href={href}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
        >
          See Plus · {PLUS_PRICE}/month
        </Link>
      </div>
    </div>
  );
}

/** "7 of 10 products" bar for Free accounts. */
export function ProductUsage({ count, limit }: { count: number; limit: number }) {
  const pct = Math.min(100, Math.round((count / limit) * 100));
  const full = count >= limit;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
      <span className="text-ink">
        <strong className="font-semibold">{count}</strong> of {limit} products on the Free plan
      </span>
      <span className="h-1.5 w-32 overflow-hidden rounded-full bg-surface" aria-hidden>
        <span className={cn("block h-full rounded-full", full ? "bg-amber-500" : "bg-brand")} style={{ width: `${pct}%` }} />
      </span>
      <Link href="/plans" className="font-medium text-brand-deep hover:underline">
        {full ? "Upgrade for unlimited" : "Plans"}
      </Link>
    </div>
  );
}
