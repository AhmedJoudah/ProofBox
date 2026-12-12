import type { Metadata } from "next";
import Link from "next/link";
import { getAccount } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { PageHeader, primaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { PlanCards, PlanComparison } from "@/components/plans/plan-cards";
import { PlusBadge } from "@/components/plans/plan-ui";
import { DowngradeButton } from "@/components/plans/downgrade-button";

export const metadata: Metadata = { title: "Plans" };

const FEATURE_NOTE: Record<string, string> = {
  products: "Unlimited products are part of ProofBox Plus.",
  recurring: "Repeating maintenance schedules are part of ProofBox Plus.",
  reminders: "Extra and custom reminder days are part of ProofBox Plus.",
  insights: "Spending, category and coverage insights are part of ProofBox Plus.",
  export: "Data export and backup are part of ProofBox Plus.",
  household: "Household members are part of ProofBox Plus.",
  settings: "Household members and data export are part of ProofBox Plus.",
  claims: "The detailed claim report is part of ProofBox Plus.",
};

const NOTICE: Record<string, { kind: "success" | "info" | "error"; text: string }> = {
  upgraded: { kind: "success", text: "ProofBox Plus is active (demonstration). All Plus features are unlocked." },
  downgraded: { kind: "info", text: "You are back on ProofBox Free. All your products and records are kept; Free limits apply to new additions and reminders." },
  failed: { kind: "error", text: "The plan could not be changed. Please try again." },
};

const SOURCE_LABEL: Record<string, string> = {
  default: "standard account", demo: "demonstration upgrade", admin: "set by an administrator", payment: "paid subscription",
};

export default async function PlansPage({ searchParams }: PageProps<"/plans">) {
  const sp = await searchParams;
  const feature = typeof sp.feature === "string" ? FEATURE_NOTE[sp.feature] : undefined;
  const notice = typeof sp.notice === "string" ? NOTICE[sp.notice] : undefined;
  const account = await getAccount();
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("subscription_events")
    .select("from_plan, to_plan, source, created_at")
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <>
      <PageHeader title="Plans" description="Choose how much ProofBox does for you. You can change plans at any time." />
      <div className="space-y-6">
        {notice && <FormAlert kind={notice.kind}>{notice.text}</FormAlert>}
        {feature && !account.isPlus && <FormAlert kind="info">{feature}</FormAlert>}

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div>
            <p className="text-sm text-muted-foreground">Your current plan</p>
            <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-navy">
              {account.isPlus ? "ProofBox Plus" : "ProofBox Free"}
              {account.isPlus && <PlusBadge label={account.source === "payment" ? "Plus" : "Plus · demo"} />}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {account.isPlus
                ? `Active since ${formatDate(account.since)} · ${SOURCE_LABEL[account.source] ?? account.source}`
                : `${account.productCount} of ${account.productLimit} products used`}
            </p>
          </div>
          {account.isAdmin && (
            <Link href="/admin" className="text-sm font-medium text-brand-deep hover:underline">Administrator: manage plans →</Link>
          )}
        </section>

        <PlanCards
          current={account.plan}
          freeAction={account.isPlus ? <DowngradeButton /> : undefined}
          plusAction={
            account.isPlus ? undefined : (
              <Link href="/plans/checkout" className={`${primaryLink} w-full justify-center`}>Upgrade to Plus</Link>
            )
          }
        />

        <FormAlert kind="info">
          <strong className="font-semibold">Demonstration mode.</strong> ProofBox is a university project: no payment
          is processed and no card details are ever requested. $3.99/month is the planned price. Plus is switched on
          for designated demo accounts or by an administrator.
        </FormAlert>

        <div>
          <h2 className="mb-3 text-lg font-semibold">Compare plans</h2>
          <PlanComparison />
        </div>

        {events && events.length > 0 && (
          <div>
            <h2 className="mb-3 text-lg font-semibold">Plan history</h2>
            <ul className="divide-y divide-line rounded-2xl border border-line bg-white text-sm">
              {events.map((e, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                  <span className="text-ink">
                    {e.from_plan === "free" ? "Free" : "Plus"} → <strong>{e.to_plan === "free" ? "Free" : "Plus"}</strong>
                    <span className="text-muted-foreground"> · {SOURCE_LABEL[e.source as string] ?? e.source}</span>
                  </span>
                  <span className="text-muted-foreground">{formatDate(e.created_at as string)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
