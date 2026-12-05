import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatBytes, formatDate } from "@/lib/format";
import { PageHeader, primaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";

export const metadata: Metadata = { title: "Receipts" };

export default async function ReceiptsPage({ searchParams }: PageProps<"/receipts">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("receipts")
    .select("id, original_filename, mime_type, file_size_bytes, upload_date, products(count)")
    .order("upload_date", { ascending: false })
    .limit(500);
  const receipts = (data ?? []).map((r) => ({
    ...r,
    productCount: (r.products as unknown as { count: number }[] | null)?.[0]?.count ?? 0,
  }));

  return (
    <>
      <PageHeader
        title="Receipts"
        description="Your stored receipts and invoices."
        actions={
          <Link href="/receipts/new" className={primaryLink}>
            <Upload className="size-4" /> Upload receipt
          </Link>
        }
      />
      {sp.notice === "deleted" && (
        <div className="mb-4">
          <FormAlert kind="success">Receipt deleted. Products from it were kept.</FormAlert>
        </div>
      )}
      {receipts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
            <FileText className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No receipts yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Upload a photo or PDF of a receipt to keep proof of purchase safe.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {receipts.map((r) => (
            <li key={r.id}>
              <Link href={`/receipts/${r.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-surface sm:px-5">
                <FileText className="size-5 shrink-0 text-brand-deep" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-navy">{r.original_filename}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(r.upload_date)} · {formatBytes(r.file_size_bytes)}
                  </p>
                </div>
                <span className={r.productCount ? "text-sm text-ink" : "text-sm font-medium text-amber-700"}>
                  {r.productCount ? `${r.productCount} product${r.productCount === 1 ? "" : "s"}` : "No products yet"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
