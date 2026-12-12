import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";

/**
 * ProofBox Plus: download the user's own records.
 *   /export?format=csv   products with warranty dates (opens in Excel)
 *   /export?format=json  full backup of all records (no uploaded files)
 * RLS limits every query to the logged-in user's rows; the plan is checked
 * on the server from the database.
 */
export async function GET(req: NextRequest) {
  const account = await getAccount(); // redirects to /login when logged out
  if (!account.isPlus) return NextResponse.redirect(new URL("/plans?feature=export", req.url));

  const format = req.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const supabase = await createClient();
  const stamp = new Date().toISOString().slice(0, 10);
  const { data: products, error } = await supabase
    .from("products")
    .select("id, product_name, brand, model, category, purchase_date, purchase_price, currency, seller_name, invoice_number, description, member_id, created_at, warranties(start_date, duration_months, expiration_date, provider, terms)")
    .order("purchase_date", { ascending: false });
  if (error) return new NextResponse("Export failed. Please try again.", { status: 500 });

  if (format === "csv") {
    const { data: members } = await supabase.from("household_members").select("id, name");
    const memberName = new Map((members ?? []).map((m) => [m.id, m.name]));
    const head = ["Product", "Brand", "Model", "Category", "Purchase date", "Price", "Currency", "Store", "Invoice",
      "Warranty start", "Warranty months", "Warranty end", "Warranty provider", "Belongs to"];
    const lines = (products ?? []).map((p) => {
      const w = (Array.isArray(p.warranties) ? p.warranties[0] : p.warranties) as Record<string, unknown> | null;
      return [p.product_name, p.brand, p.model, p.category, p.purchase_date, p.purchase_price, p.currency, p.seller_name,
        p.invoice_number, w?.start_date, w?.duration_months, w?.expiration_date, w?.provider,
        p.member_id ? memberName.get(p.member_id) : ""].map(csvCell).join(",");
    });
    const body = "﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n");
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="proofbox-products-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const [profile, receipts, tasks, completions, members, reports] = await Promise.all([
    supabase.from("profiles").select("full_name, notify_warranty, notify_maintenance, notify_email, warranty_reminder_days, maintenance_reminder_days").maybeSingle(),
    supabase.from("receipts").select("id, original_filename, mime_type, file_size_bytes, processing_status, extracted_text, upload_date"),
    supabase.from("maintenance_tasks").select("id, product_id, task_name, description, due_date, recurrence_value, recurrence_unit, status, reminders_enabled, last_completed_at, created_at"),
    supabase.from("maintenance_completions").select("task_id, due_date, completed_at, notes"),
    supabase.from("household_members").select("id, name, created_at"),
    supabase.from("claim_reports").select("id, product_id, issue_description, issue_date, requested_resolution, additional_notes, created_at"),
  ]);
  const backup = {
    format: "proofbox-backup",
    version: 1,
    exported_at: new Date().toISOString(),
    note: "Records only. Uploaded files (receipts, photos, documents, PDFs) stay in ProofBox storage.",
    profile: profile.data,
    products,
    receipts: receipts.data,
    maintenance_tasks: tasks.data,
    maintenance_completions: completions.data,
    household_members: members.data,
    claim_reports: reports.data,
  };
  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="proofbox-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/** CSV cell with quotes; a leading = + - @ is neutralised so spreadsheets do not run it as a formula. */
function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
