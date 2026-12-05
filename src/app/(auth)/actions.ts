"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";
import {
  checkEmail,
  checkFullName,
  checkPassword,
  safeNextPath,
  text,
} from "@/lib/auth/validation";

export type FormState = {
  error?: string;
  message?: string;
  /** values to put back into the form after an error (never passwords) */
  values?: Record<string, string>;
};

/** Turn Supabase errors into plain messages without leaking backend details. */
function friendly(err: { message?: string; code?: string } | null): string {
  const m = (err?.message ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "Email or password is incorrect.";
  if (m.includes("email not confirmed"))
    return "Please confirm your email first. Check your inbox for the link.";
  if (m.includes("rate limit") || err?.code === "over_email_send_rate_limit")
    return "Too many attempts. Please wait a few minutes and try again.";
  if (m.includes("same as the old") || err?.code === "same_password")
    return "New password must be different from the old one.";
  if (err?.code === "email_address_invalid")
    return "This email address can't be used. Please use a real email address.";
  if (err?.code === "email_address_not_authorized")
    return "We can't send email to this address yet. Use the email of the Supabase project owner, or ask the admin to set up email sending.";
  if (err?.code === "signup_disabled") return "New sign-ups are turned off at the moment.";
  if (m.includes("weak") || err?.code === "weak_password")
    return "That password is too weak. Choose a longer, less common one.";
  console.error("[auth]", err?.code, err?.message);
  return "Something went wrong. Please try again.";
}

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const next = safeNextPath(form.get("next"));
  const values = { email };

  const emailErr = checkEmail(email);
  if (emailErr) return { error: emailErr, values };
  if (!password) return { error: "Enter your password.", values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: friendly(error), values };

  redirect(next);
}

export async function register(_prev: FormState, form: FormData): Promise<FormState> {
  const fullName = text(form, "full_name");
  const email = text(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const confirm = typeof form.get("confirm") === "string" ? (form.get("confirm") as string) : "";
  const values = { full_name: fullName, email };

  const err =
    checkFullName(fullName) ??
    checkEmail(email) ??
    checkPassword(password) ??
    (password !== confirm ? "Passwords do not match." : null);
  if (err) return { error: err, values };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/dashboard`,
    },
  });
  if (error) {
    if ((error.message ?? "").toLowerCase().includes("already registered"))
      return { error: "An account with this email already exists. Try logging in.", values };
    return { error: friendly(error), values };
  }

  // Email confirmation turned off in Supabase: user is logged in straight away.
  if (data.session) redirect("/dashboard");

  return {
    message: `We sent a confirmation link to ${email}. Open it to activate your account, then log in.`,
  };
}

export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const emailErr = checkEmail(email);
  if (emailErr) return { error: emailErr, values: { email } };

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
  });
  if (error && (error.code === "over_email_send_rate_limit" || /rate limit/i.test(error.message)))
    return { error: friendly(error), values: { email } };

  // Same answer whether or not the account exists (does not reveal who is registered).
  return {
    message: "If an account exists for that email, a reset link is on its way. Check your inbox.",
  };
}

export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const confirm = typeof form.get("confirm") === "string" ? (form.get("confirm") as string) : "";
  const err = checkPassword(password) ?? (password !== confirm ? "Passwords do not match." : null);
  if (err) return { error: err };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub)
    return { error: "Your reset link has expired. Request a new one from the Forgot password page." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: friendly(error) };

  redirect("/dashboard?notice=password-updated");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?notice=signed-out");
}
