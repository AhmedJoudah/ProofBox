"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BUCKETS, isOwnPath } from "@/lib/catalog";
import { isUUID, parseISODate } from "@/lib/parse";
import { todayISO } from "@/lib/warranty";

export type ClaimFields = {
  issue_description: string;
  issue_date: string;
  requested_resolution: string;
  additional_notes: string;
};

/** Same checks as the browser, repeated on the server. Returns an error text or null. */
function checkClaim(f: ClaimFields): string | null {
  const desc = f.issue_description.trim();
  if (!desc) return "Describe the problem.";
  if (desc.length > 5000) return "The description is too long (max 5000 characters).";
  if (f.issue_date) {
    const d = parseISODate(f.issue_date);
    if (!d) return "The date the problem started is not a valid date.";
    if (d > todayISO()) return "The date the problem started cannot be in the future.";
  }
  if (f.requested_resolution.length > 1000) return "Requested resolution is too long.";
  if (f.additional_notes.length > 5000) return "Additional notes are too long (max 5000 characters).";
  return null;
}

export async function validateClaim(f: ClaimFields): Promise<{ error?: string }> {
  await getCurrentUser();
  const err = checkClaim(f);
  return err ? { error: err } : {};
}

/** Stores the claim record after the browser uploaded the generated PDF. */
export async function saveClaimReport(
  productId: string,
  reportId: string,
  fields: ClaimFields,
  filePath: string
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const cleanup = () => supabase.storage.from(BUCKETS.reports.id).remove([filePath]);

  if (!isUUID(productId) || !isUUID(reportId)) return { error: "Product not found." };
  if (!isOwnPath(filePath, user.id)) return { error: "The report file could not be saved. Please try again." };
  const err = checkClaim(fields);
  if (err) {
    await cleanup();
    return { error: err };
  }

  const { error } = await supabase.from("claim_reports").insert({
    id: reportId,
    product_id: productId,
    user_id: user.id,
    issue_description: fields.issue_description.trim(),
    issue_date: fields.issue_date || null,
    requested_resolution: fields.requested_resolution.trim() || null,
    additional_notes: fields.additional_notes.trim() || null,
    generated_file_path: filePath,
  });
  if (error) {
    console.error("[claims] insert", error.code, error.message);
    await cleanup();
    return { error: "The report could not be saved. Please try again." };
  }
  refresh();
  return {};
}

export async function deleteClaimReport(reportId: string) {
  await getCurrentUser();
  if (!isUUID(reportId)) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("claim_reports")
    .select("generated_file_path")
    .eq("id", reportId)
    .maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("claim_reports").delete().eq("id", reportId);
  if (!error && data.generated_file_path) {
    await supabase.storage.from(BUCKETS.reports.id).remove([data.generated_file_path]);
  }
  refresh();
}
