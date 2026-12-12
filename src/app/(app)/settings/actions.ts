"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { checkFullName, checkPassword, text } from "@/lib/auth/validation";

export type SettingsState = { error?: string; message?: string };

export async function saveProfile(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const fullName = text(form, "full_name");
  const err = checkFullName(fullName);
  if (err) return { error: err };

  const supabase = await createClient();
  // RLS + column grants: only name and the reminder switches can change
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      notify_warranty: form.get("notify_warranty") === "on",
      notify_maintenance: form.get("notify_maintenance") === "on",
      notify_email: form.get("notify_email") === "on",
    })
    .eq("id", user.id);
  if (error) {
    console.error("[settings] profile", error.code, error.message);
    return { error: "Could not save. Please try again." };
  }
  refresh();
  return { message: "Saved." };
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
