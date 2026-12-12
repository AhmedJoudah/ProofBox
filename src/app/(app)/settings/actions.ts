"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { checkFullName, checkPassword, text } from "@/lib/auth/validation";
import { getAccount } from "@/lib/account";
import { isUUID } from "@/lib/parse";
import { MAINTENANCE_DAY_CHOICES, WARRANTY_DAY_CHOICES } from "@/lib/plans";

export type SettingsState = { error?: string; message?: string };

export async function saveProfile(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const fullName = text(form, "full_name");
  const err = checkFullName(fullName);
  if (err) return { error: err };

  // reminder days: Plus only (on Free the database ignores them anyway)
  let days: { warranty_reminder_days?: number[]; maintenance_reminder_days?: number[] } = {};
  if (form.get("custom_days") === "1" && (await getAccount()).isPlus) {
    const pick = (name: string, allowed: number[]) =>
      [...new Set(form.getAll(name).map(Number))].filter((d) => allowed.includes(d)).sort((a, b) => b - a);
    const w = pick("warranty_days", WARRANTY_DAY_CHOICES);
    if (w.length === 0) return { error: "Pick at least one warranty reminder day." };
    days = { warranty_reminder_days: w, maintenance_reminder_days: pick("maintenance_days", MAINTENANCE_DAY_CHOICES) };
  }

  const supabase = await createClient();
  // RLS + column grants: only name, the reminder switches and reminder days can change
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      notify_warranty: form.get("notify_warranty") === "on",
      notify_maintenance: form.get("notify_maintenance") === "on",
      notify_email: form.get("notify_email") === "on",
      ...days,
    })
    .eq("id", user.id);
  if (error) {
    console.error("[settings] profile", error.code, error.message);
    return { error: "Could not save. Please try again." };
  }
  refresh();
  return { message: "Saved." };
}

export async function addMember(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const name = text(form, "member_name");
  if (!name) return { error: "Enter a name." };
  if (name.length > 60) return { error: "The name is too long (max 60 characters)." };
  const supabase = await createClient();
  // the database policy allows this only on Plus
  const { error } = await supabase.from("household_members").insert({ name, user_id: user.id });
  if (error) {
    if (error.code === "23505") return { error: "That name is already on the list." };
    if (error.code === "42501") return { error: "Household members are part of ProofBox Plus." };
    console.error("[settings] member", error.code, error.message);
    return { error: "Could not add. Please try again." };
  }
  refresh();
  return {};
}

export async function deleteMember(memberId: string) {
  await getCurrentUser();
  if (!isUUID(memberId)) return;
  const supabase = await createClient();
  await supabase.from("household_members").delete().eq("id", memberId);
  refresh();
}

export async function changePassword(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const current = typeof form.get("current") === "string" ? (form.get("current") as string) : "";
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const confirm = typeof form.get("confirm") === "string" ? (form.get("confirm") as string) : "";
  if (!current) return { error: "Enter your current password." };
  const err = checkPassword(password) ?? (password !== confirm ? "New passwords do not match." : null);
  if (err) return { error: err };
  if (password === current) return { error: "New password must be different from the old one." };
  if (!user.email) return { error: "Could not check your account. Please log in again." };

  const supabase = await createClient();
  // prove the current password before changing it (protects an unattended, logged-in browser)
  const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (authErr) {
    if (/rate limit/i.test(authErr.message)) return { error: "Too many attempts. Please wait a few minutes and try again." };
    return { error: "Current password is incorrect." };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password") return { error: "That password is too weak. Choose a longer, less common one." };
    console.error("[settings] password", error.code, error.message);
    return { error: "Could not change the password. Please try again." };
  }
  return { message: "Password changed." };
}
