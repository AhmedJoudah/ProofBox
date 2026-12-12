import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/account";
import { PLUS_PRICE } from "@/lib/plans";
import { PageHeader } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { DemoCheckoutForm } from "@/components/plans/demo-checkout-form";

export const metadata: Metadata = { title: "Upgrade to Plus" };

export default async function CheckoutPage() {
  const account = await getAccount();
  if (account.isPlus) redirect("/plans");

  return (
    <>
      <PageHeader title="Upgrade to ProofBox Plus" back={{ href: "/plans", label: "Plans" }} />
      <div className="grid max-w-4xl gap-5 md:grid-cols-[1fr_320px]">
        <section className="space-y-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
            Demonstration checkout
          </span>
          <p className="text-sm text-ink">
            This shows how upgrading will work. <strong>No payment is taken and no card details are requested.</strong>{" "}
            In a real launch this step would open a secure payment page from a payment provider.
          </p>
          {account.isDemoAccount ? (
            <DemoCheckoutForm />
          ) : (
            <FormAlert kind="info">
              This account is not a demonstration account, so Plus cannot be switched on here. Ask the project
              administrator to activate Plus for you, or to add your account to the demo accounts.
            </FormAlert>
          )}
        </section>
        <aside className="h-fit rounded-2xl border border-line bg-white p-5 text-sm">
          <h2 className="font-semibold text-navy">Order summary</h2>
          <dl className="mt-3 space-y-2">
            <div className="flex justify-between"><dt className="text-muted-foreground">Plan</dt><dd>ProofBox Plus</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Billing</dt><dd>Monthly</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Price</dt><dd>{PLUS_PRICE} / month</dd></div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold">
              <dt>Charged today</dt><dd>$0.00 (demo)</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">You can switch back to Free at any time on the Plans page. Your data is kept.</p>
        </aside>
      </div>
    </>
  );
}
