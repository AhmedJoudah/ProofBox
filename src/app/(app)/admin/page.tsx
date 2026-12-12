import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAccount } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { PlusBadge } from "@/components/plans/plan-ui";
import { adminSetPlan } from "../plans/actions";

export const metadata: Metadata = { title: "Administrator · Plans" };

type Row = {
  user_id: string; email: string; full_name: string | null; plan: "free" | "plus"; source: string;
  updated_at: string | null; products: number; is_demo_account: boolean;
};

export default async function AdminPage() {
  const account = await getAccount();
  if (!account.isAdmin) notFound(); // the database refuses non-admins as well
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_subscriptions");
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title="Manage plans" description="Administrator view. Switch any account between Free and Plus (demonstration, no payment)."
        back={{ href: "/plans", label: "Plans" }} />
      {error && <FormAlert kind="error">Could not load the accounts.</FormAlert>}
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line bg-surface/60 text-left">
              <th className="px-4 py-3 font-semibold text-navy">Account</th>
              <th className="px-4 py-3 font-semibold text-navy">Plan</th>
              <th className="px-4 py-3 font-semibold text-navy">Products</th>
              <th className="px-4 py-3 font-semibold text-navy">Changed</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.user_id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-navy">{r.full_name || "—"}</p>
                  <p className="text-muted-foreground">{r.email}{r.is_demo_account ? " · demo account" : ""}</p>
                </td>
                <td className="px-4 py-3">
                  {r.plan === "plus" ? <PlusBadge /> : <span className="text-ink">Free</span>}
                  <span className="ml-1 text-xs text-muted-foreground">({r.source})</span>
                </td>
                <td className="px-4 py-3 text-ink">{r.products}</td>
                <td className="px-4 py-3 text-muted-foreground">{r.updated_at ? formatDate(r.updated_at) : "—"}</td>
                <td className="px-4 py-3 text-right">
                  <form action={adminSetPlan.bind(null, r.user_id, r.plan === "plus" ? "free" : "plus")}>
                    <button type="submit"
                      className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 font-medium text-navy hover:bg-surface">
                      {r.plan === "plus" ? "Set Free" : "Set Plus"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
