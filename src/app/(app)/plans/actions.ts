"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isUUID } from "@/lib/parse";
import { planErrorMessage } from "@/lib/plans";

/*
 * Plan changes go only through database functions (0004_plans.sql), which
 * check who may do what. DEMONSTRATION MODE: no payment is taken.
 * A payment gateway would replace activateDemoPlus with a checkout session
 * and a webhook that calls set_plan_internal(..., 'payment', ...) (docs/PLANS.md).
 */

export type PlanState = { error?: string };

export async function activateDemoPlus(_prev: PlanState, form: FormData): Promise<PlanState> {
  await getCurrentUser();
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm this is a demonstration upgrade." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_my_plan", { p_plan: "plus" });
  if (error) return { error: planErrorMessage(error) ?? "Could not change the plan. Please try again." };
  redirect("/plans?notice=upgraded");
}

export async function downgradeToFree() {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_my_plan", { p_plan: "free" });
  if (error) {
    console.error("[plans] downgrade", error.code, error.message);
    redirect("/plans?notice=failed");
  }
  redirect("/plans?notice=downgraded");
}

export async function adminSetPlan(userId: string, plan: "free" | "plus") {
  await getCurrentUser();
  if (!isUUID(userId) || (plan !== "free" && plan !== "plus")) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_plan", { p_user: userId, p_plan: plan });
  if (error) console.error("[admin] set plan", error.code, error.message);
  refresh();
}
