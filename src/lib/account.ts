import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { FREE_PRODUCT_LIMIT, type PlanId } from "@/lib/plans";

export type Account = {
  plan: PlanId;
  isPlus: boolean;
  source: "default" | "demo" | "admin" | "payment";
  since: string | null;
  isDemoAccount: boolean;
  isAdmin: boolean;
  productCount: number;
  productLimit: number | null; // null = unlimited
  atProductLimit: boolean;
};

/**
 * The logged-in user's plan, read from the database (public.my_account()).
 * The browser cannot change it: only the database functions in
 * 0004_plans.sql write subscriptions. Cached per request.
 */
export const getAccount = cache(async (): Promise<Account> => {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_account").maybeSingle();
  if (error) console.error("[account] my_account", error.code, error.message);
  const row = (data ?? null) as null | {
    plan: PlanId; source: Account["source"]; since: string | null; is_demo_account: boolean;
    is_admin: boolean; product_count: number; product_limit: number | null;
  };
  // fail closed: if the plan cannot be read, treat the account as Free
  const plan: PlanId = row?.plan === "plus" ? "plus" : "free";
  const count = Number(row?.product_count ?? 0);
  const limit = plan === "plus" ? null : (row?.product_limit ?? FREE_PRODUCT_LIMIT);
  return {
    plan,
    isPlus: plan === "plus",
    source: row?.source ?? "default",
    since: row?.since ?? null,
    isDemoAccount: Boolean(row?.is_demo_account),
    isAdmin: Boolean(row?.is_admin),
    productCount: count,
    productLimit: limit,
    atProductLimit: limit !== null && count >= limit,
  };
});

/** For Plus-only pages and routes. Free users are sent to the plans page. */
export async function requirePlus(feature: string): Promise<Account> {
  const account = await getAccount();
  if (!account.isPlus) redirect(`/plans?feature=${encodeURIComponent(feature)}`);
  return account;
}
