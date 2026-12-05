import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/products/queries";
import { BUCKETS } from "@/lib/catalog";
import { isUUID } from "@/lib/parse";
import { todayISO } from "@/lib/warranty";
import { PageHeader } from "@/components/page-header";
import { ReceiptScanner } from "@/components/receipts/receipt-scanner";

export const metadata: Metadata = { title: "Scan receipt" };

export default async function ScanReceiptPage({ params, searchParams }: PageProps<"/receipts/[id]/scan">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUUID(id)) notFound();

  const supabase = await createClient();
  const { data: receipt } = await supabase
    .from("receipts")
    .select("id, file_path, original_filename, mime_type, extracted_text, processing_status")
    .eq("id", id)
    .maybeSingle();
  if (!receipt) notFound();

  const url = await signedUrl(BUCKETS.receipts.id, receipt.file_path, 900);
  if (!url) notFound();

  // ?rescan=1 forces a fresh scan even if text was saved before
  const savedText =
    sp.rescan === "1" || receipt.processing_status !== "processed" ? null : receipt.extracted_text;

  return (
    <>
      <PageHeader
        title="Scan receipt"
        description={receipt.original_filename}
        back={{ href: `/receipts/${receipt.id}`, label: "Back to receipt" }}
      />
      <div className="max-w-4xl">
        <ReceiptScanner
          receiptId={receipt.id}
          fileUrl={url}
          mimeType={receipt.mime_type}
          savedText={savedText}
          today={todayISO()}
        />
      </div>
    </>
  );
}
