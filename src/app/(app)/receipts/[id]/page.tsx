import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText, Plus, ScanText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listProductsForReceipt, signedUrl } from "@/lib/products/queries";
import { BUCKETS } from "@/lib/catalog";
import { formatBytes, formatDate, formatMoney } from "@/lib/format";
import { isUUID } from "@/lib/parse";
import { WarrantyBadge } from "@/components/products/warranty-badge";
import { PageHeader, primaryLink, secondaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { ConfirmDelete } from "@/components/confirm-delete";
import { deleteReceipt } from "../actions";

export const metadata: Metadata = { title: "Receipt" };

const NOTICES: Record<string, { kind: "success" | "error"; text: string }> = {
  uploaded: { kind: "success", text: "Receipt uploaded. Now add the products that are on it." },
  added: { kind: "success", text: "Product saved. Add another product from this receipt, or you are done." },
  "delete-failed": { kind: "error", text: "The receipt could not be deleted. Please try again." },
};

export default async function ReceiptPage({ params, searchParams }: PageProps<"/receipts/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUUID(id)) notFound();

  const supabase = await createClient();
  const { data: receipt } = await supabase
    .from("receipts")
    .select("id, file_path, original_filename, mime_type, file_size_bytes, upload_date, processing_status")
    .eq("id", id)
    .maybeSingle();
  if (!receipt) notFound();

  const [url, products] = await Promise.all([
    signedUrl(BUCKETS.receipts.id, receipt.file_path),
    listProductsForReceipt(receipt.id),
  ]);
  const isPdf = receipt.mime_type === "application/pdf";
  const noticeKey = typeof sp.notice === "string" ? sp.notice : "";
  const savedCount = noticeKey.match(/^saved-(\d+)$/)?.[1];
  const notice = savedCount
    ? { kind: "success" as const, text: `${savedCount} product${savedCount === "1" ? "" : "s"} saved from this receipt.` }
    : NOTICES[noticeKey];
  const scanned = receipt.processing_status === "processed";

  return (
    <>
      <PageHeader
        title={receipt.original_filename}
        description={`Uploaded ${formatDate(receipt.upload_date)} · ${formatBytes(receipt.file_size_bytes)}`}
        back={{ href: "/receipts", label: "Receipts" }}
        actions={
          <>
            <Link href={`/receipts/${receipt.id}/scan${scanned ? "?rescan=1" : ""}`} className={secondaryLink}>
              <ScanText className="size-4" /> {scanned ? "Scan again" : "Scan receipt"}
            </Link>
            <ConfirmDelete
              action={deleteReceipt.bind(null, receipt.id)}
              label="Delete receipt"
              question="Delete the receipt file? Products from it are kept."
            />
          </>
        }
      />

      {notice && (
        <div className="mb-4">
          <FormAlert kind={notice.kind}>{notice.text}</FormAlert>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">
              Products on this receipt <span className="text-muted-foreground">({products.length})</span>
            </h2>
            <Link href={`/products/new?receipt=${receipt.id}`} className={primaryLink}>
              <Plus className="size-4" /> {products.length ? "Add another product" : "Add product"}
            </Link>
          </div>
          {products.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No products yet. Add each item on the receipt that you want to keep track of.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
              {products.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-navy">{p.product_name}</p>
                      <p className="text-sm text-muted-foreground">{formatMoney(p.purchase_price, p.currency)}</p>
                    </div>
                    <WarrantyBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="rounded-2xl border border-line bg-white p-4">
          {url && !isPdf ? (
            // eslint-disable-next-line @next/next/no-img-element -- private signed URL
            <img src={url} alt={`Receipt ${receipt.original_filename}`} className="max-h-[520px] w-full rounded-lg object-contain" />
          ) : (
            <div className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-lg bg-surface text-sm text-muted-foreground">
              <FileText className="size-8" /> {isPdf ? "PDF document" : "Preview not available"}
            </div>
          )}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className={`${secondaryLink} mt-3 w-full justify-center`}>
              <ExternalLink className="size-4" /> Open original
            </a>
          )}
          <p className="mt-2 text-center text-xs text-muted-foreground">Private link, valid for 10 minutes.</p>
        </aside>
      </div>
    </>
  );
}
