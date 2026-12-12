import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { PlanCards, PlanComparison } from "@/components/plans/plan-cards";

export const metadata: Metadata = {
  title: "Pricing",
  description: "ProofBox Free and ProofBox Plus: keep receipts, warranties and maintenance in one place.",
};

const cta = "inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors";

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <main className="flex-1">
        <section className="border-b border-line bg-surface py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-wide text-brand">Pricing</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy sm:text-4xl">
                Free for the essentials. Plus for the whole household.
              </h1>
              <p className="mt-3 text-muted-foreground">
                Start free with up to 10 products. Upgrade when you want more reminders, insights and room to grow.
              </p>
            </div>
            <div className="mt-10">
              <PlanCards
                freeAction={<Link href="/register" className={`${cta} border border-line bg-white text-navy hover:bg-surface`}>Start free</Link>}
                plusAction={<Link href="/plans" className={`${cta} bg-brand text-white hover:bg-brand-deep`}>Get Plus</Link>}
              />
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Prices in US dollars. ProofBox is currently a university project in demonstration mode: no payments are processed.
            </p>
          </div>
        </section>
        <section className="py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <h2 className="mb-4 text-xl font-semibold text-navy">Compare plans</h2>
            <PlanComparison />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
