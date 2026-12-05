import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { getProduct, signedUrl } from "@/lib/products/queries";
import { BUCKETS, categoryLabel } from "@/lib/catalog";
import { STATUS_LABEL } from "@/lib/warranty";
import { formatDate, formatMoney } from "@/lib/format";
import { isUUID } from "@/lib/parse";
import type { ClaimContext } from "@/lib/claim-pdf";
import { ClaimBuilder } from "@/components/claims/claim-builder";
import { PageHeader } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";

export const metadata: Metadata = { title: "Warranty claim report" };

const mimeOf = (path: string) =>
  path.endsWith(".pdf") ? "application/pdf" : path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";

export default async function ClaimPage({ params }: PageProps<"/products/[id]/claim">) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!isUUID(id)) notFound();
  const product = await getProduct(id);
  if (!product) notFound();

  const supabase = await createClient();
  const [{ data: profile }, { data: receipt }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    product.receipt_id
      ? supabase.from("receipts").select("file_path, mime_type").eq("id", product.receipt_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // signed links live 30 minutes: long enough to fill in the form
  const attachments: ClaimContext["attachments"] = [];
  if (receipt) {
    const url = await signedUrl(BUCKETS.receipts.id, receipt.file_path, 1800);
    if (url) attachments.push({ label: "Receipt / invoice", url, mime: receipt.mime_type });
  }
  const docPath = product.warranty?.document_path;
  if (docPath) {
    const url = await signedUrl(BUCKETS.warrantyDocs.id, docPath, 1800);
    if (url) attachments.push({ label: "Warranty document", url, mime: mimeOf(docPath) });
  }
  if (product.image_path) {
    const url = await signedUrl(BUCKETS.productImages.id, product.image_path, 1800);
    if (url) attachments.push({ label: "Product photo", url, mime: mimeOf(product.image_path) });
  }

  const w = product.warranty;
  const context: ClaimContext = {
    owner: { name: profile?.full_name ?? "", email: user.email ?? "" },
    product: {
      name: product.product_name,
      brand: product.brand ?? "",
      model: product.model ?? "",
      category: categoryLabel(product.category),
      description: product.description ?? "",
    },
    purchase: {
      date: product.purchase_date ? formatDate(product.purchase_date) : "",
      price: product.purchase_price !== null ? formatMoney(product.purchase_price, product.currency) : "",
      seller: product.seller_name ?? "",
      invoice: product.invoice_number ?? "",
    },
    warranty: w
      ? {
          status: STATUS_LABEL[product.status],
          start: w.start_date ? formatDate(w.start_date) : "",
          length: w.duration_months ? `${w.duration_months} months` : "",
          end: w.expiration_date ? formatDate(w.expiration_date) : "",
          provider: w.provider ?? "",
          terms: w.terms ?? "",
        }
      : null,
    attachments,
  };

  return (
    <>
      <PageHeader
        title="Warranty claim report"
        description={`For ${product.product_name}. Fill in the problem, check the preview, and download a PDF you can send to the seller or service.`}
        back={{ href: `/products/${id}`, label: product.product_name }}
      />
      <div className="max-w-3xl space-y-4">
        {product.status === "expired" && (
          <FormAlert kind="info">
            The warranty for this product has ended ({formatDate(w?.expiration_date)}). You can still create the report.
          </FormAlert>
        )}
        <ClaimBuilder productId={id} userId={user.id} context={context} />
      </div>
    </>
  );
}
