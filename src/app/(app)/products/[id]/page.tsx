import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileCheck2, FileDown, FileText, FileWarning, ImageOff, Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProduct, signedUrl } from "@/lib/products/queries";
import { BUCKETS, categoryLabel } from "@/lib/catalog";
import { daysBetween, todayISO } from "@/lib/warranty";
import { formatDate, formatMoney } from "@/lib/format";
import { isUUID } from "@/lib/parse";
import { WarrantyBadge } from "@/components/products/warranty-badge";
import { PageHeader, secondaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { ConfirmDelete } from "@/components/confirm-delete";
import { listTasks } from "@/lib/maintenance-queries";
import { recurrenceText } from "@/lib/maintenance";
import { TaskBadge } from "@/components/maintenance/task-badge";
import { deleteProduct } from "../actions";
import { deleteClaimReport } from "./claim/actions";

async function listReports(productId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("claim_reports")
    .select("id, created_at, generated_file_path")
    .eq("product_id", productId)
    .order("created_at", { ascending: false })
    .limit(20);
  return Promise.all(
    (data ?? []).map(async (r) => ({ ...r, url: await signedUrl(BUCKETS.reports.id, r.generated_file_path) }))
  );
}

export const metadata: Metadata = { title: "Product" };

const NOTICES: Record<string, { kind: "success" | "error"; text: string }> = {
  created: { kind: "success", text: "Product saved." },
  updated: { kind: "success", text: "Changes saved." },
  "delete-failed": { kind: "error", text: "The product could not be deleted. Please try again." },
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children || "—"}</dd>
    </div>
  );
}

export default async function ProductPage({ params, searchParams }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUUID(id)) notFound();
  const product = await getProduct(id);
  if (!product) notFound();

  const imageUrl = await signedUrl(BUCKETS.productImages.id, product.image_path);
  let receipt: { id: string; original_filename: string } | null = null;
  if (product.receipt_id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("receipts")
      .select("id, original_filename")
      .eq("id", product.receipt_id)
      .maybeSingle();
    receipt = data;
  }

  const w = product.warranty;
  const docUrl = await signedUrl(BUCKETS.warrantyDocs.id, w?.document_path ?? null);
  const tasks = await listTasks(product.id);
  const reports = await listReports(product.id);
  const daysLeft = w?.expiration_date ? daysBetween(todayISO(), w.expiration_date) : null;
  const notice = NOTICES[typeof sp.notice === "string" ? sp.notice : ""];

  return (
    <>
      <PageHeader
        title={product.product_name}
        description={[product.brand, product.model].filter(Boolean).join(" ") || categoryLabel(product.category)}
        back={{ href: "/products", label: "Products" }}
        actions={
          <>
            <Link href={`/products/${product.id}/claim`} className={secondaryLink}>
              <FileWarning className="size-4" /> Claim report
            </Link>
            <Link href={`/products/${product.id}/edit`} className={secondaryLink}>
              <Pencil className="size-4" /> Edit
            </Link>
            <ConfirmDelete
              action={deleteProduct.bind(null, product.id)}
              label="Delete"
              question="Delete this product and its warranty?"
            />
          </>
        }
      />

      {notice && (
        <div className="mb-4">
          <FormAlert kind={notice.kind}>{notice.text}</FormAlert>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <h2 className="text-base font-semibold">Purchase</h2>
            <dl className="mt-2 divide-y divide-line">
              <Row label="Category">{categoryLabel(product.category)}</Row>
              <Row label="Purchase date">{formatDate(product.purchase_date)}</Row>
              <Row label="Price">{product.purchase_price !== null && formatMoney(product.purchase_price, product.currency)}</Row>
              <Row label="Store / seller">{product.seller_name}</Row>
              <Row label="Invoice number">{product.invoice_number}</Row>
              <Row label="Notes"><span className="whitespace-pre-line">{product.description}</span></Row>
            </dl>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Warranty</h2>
              <WarrantyBadge status={product.status} />
            </div>
            {w ? (
              <>
                {daysLeft !== null && (
                  <p className="mt-2 text-sm text-ink">
                    {daysLeft > 0 && `${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`}
                    {daysLeft === 0 && "Ends today."}
                    {daysLeft < 0 && `Ended ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago.`}
                  </p>
                )}
                <dl className="mt-2 divide-y divide-line">
                  <Row label="Start">{formatDate(w.start_date)}</Row>
                  <Row label="Length">{w.duration_months ? `${w.duration_months} months` : null}</Row>
                  <Row label="Ends">{formatDate(w.expiration_date)}</Row>
                  <Row label="Provider">{w.provider}</Row>
                  <Row label="Notes"><span className="whitespace-pre-line">{w.terms}</span></Row>
                  <Row label="Document">
                    {docUrl && (
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-brand-deep hover:underline"
                      >
                        <FileCheck2 className="size-4" /> Open warranty document
                      </a>
                    )}
                  </Row>
                </dl>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No warranty details yet.{" "}
                <Link href={`/products/${product.id}/edit`} className="font-medium text-brand-deep hover:underline">
                  Add them
                </Link>
                .
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Maintenance</h2>
              <Link href={`/maintenance/new?product=${product.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-deep hover:underline">
                <Plus className="size-4" /> Add task
              </Link>
            </div>
            {tasks.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No maintenance planned for this product.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {tasks.map((t) => (
                  <li key={t.id}>
                    <Link href={`/maintenance/${t.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand-deep">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-navy">{t.task_name}</span>
                        <span className="block text-muted-foreground">
                          {t.status === "scheduled" ? `Due ${formatDate(t.due_date)}` : "Closed"} ·{" "}
                          {recurrenceText(t.recurrence_value, t.recurrence_unit)}
                        </span>
                      </span>
                      <TaskBadge state={t.state} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-line bg-white">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- private signed URL
              <img src={imageUrl} alt={product.product_name} className="aspect-square w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 bg-surface text-sm text-muted-foreground">
                <ImageOff className="size-6" /> No photo
              </div>
            )}
          </section>
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold">Receipt</h2>
            {receipt ? (
              <Link
                href={`/receipts/${receipt.id}`}
                className="mt-3 flex items-center gap-2 rounded-lg bg-brand-light px-3 py-2.5 text-sm font-medium text-navy hover:bg-brand-soft/30"
              >
                <FileText className="size-4 shrink-0" />
                <span className="truncate">{receipt.original_filename}</span>
              </Link>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No receipt attached.</p>
            )}
          </section>
          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Claim reports</h2>
              <Link href={`/products/${product.id}/claim`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-deep hover:underline">
                <Plus className="size-4" /> New
              </Link>
            </div>
            {reports.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                If the product breaks, create a PDF report to send to the seller or service.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {reports.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                    <FileDown className="size-4 shrink-0 text-brand-deep" />
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium text-navy hover:underline">
                        {formatDate(r.created_at)} · CR-{r.id.slice(0, 8).toUpperCase()}
                      </a>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{formatDate(r.created_at)} · file missing</span>
                    )}
                    <form action={deleteClaimReport.bind(null, r.id)}>
                      <button type="submit" aria-label="Delete report" className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700">
                        <Trash2 className="size-3.5" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="px-1 text-xs text-muted-foreground">
            Added {formatDate(product.created_at)} · last changed {formatDate(product.updated_at)}
          </p>
        </aside>
      </div>
    </>
  );
}
