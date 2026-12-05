"use client";

import { useState } from "react";
import { Download, Eye, FileDown, Loader2, Pencil } from "lucide-react";
import type { ClaimContext } from "@/lib/claim-pdf";
import { saveClaimReport, validateClaim, type ClaimFields } from "@/app/(app)/products/[id]/claim/actions";
import { uploadToStorage } from "@/lib/storage-upload";
import { todayISO } from "@/lib/warranty";
import { formatDate } from "@/lib/format";
import { Field, FormAlert, SelectField, TextareaField } from "@/components/auth/form-parts";

const RESOLUTIONS = [
  { value: "Repair", label: "Repair" },
  { value: "Replacement", label: "Replacement" },
  { value: "Refund", label: "Refund" },
  { value: "Inspection / assessment", label: "Inspection / assessment" },
];

type Step = "edit" | "preview" | "done";

function P({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words text-ink">{value || "—"}</dd>
    </div>
  );
}

export function ClaimBuilder({
  productId,
  userId,
  context,
}: {
  productId: string;
  userId: string;
  context: ClaimContext;
}) {
  const [fields, setFields] = useState<ClaimFields>({
    issue_description: "",
    issue_date: "",
    requested_resolution: "Repair",
    additional_notes: "",
  });
  const [step, setStep] = useState<Step>("edit");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [download, setDownload] = useState<{ url: string; name: string } | null>(null);

  const set = (k: keyof ClaimFields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  async function toPreview() {
    setError(null);
    setBusy("Checking…");
    const res = await validateClaim(fields);
    setBusy(null);
    if (res.error) return setError(res.error);
    setStep("preview");
  }

  async function generate() {
    setError(null);
    setWarning(null);
    try {
      setBusy("Creating PDF…");
      const { buildClaimPdf } = await import("@/lib/claim-pdf");
      const reportId = crypto.randomUUID();
      const reference = "CR-" + reportId.slice(0, 8).toUpperCase();
      const { blob, skipped } = await buildClaimPdf(context, fields, { reference, createdAt: new Date() });
      const name = `warranty-claim-${context.product.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40)}-${reference}.pdf`;
      const file = new File([blob], name, { type: "application/pdf" });

      setBusy("Saving…");
      const up = await uploadToStorage("reports", userId, file);
      if ("error" in up) throw new Error(up.error);
      const saved = await saveClaimReport(productId, reportId, fields, up.path);
      if (saved.error) throw new Error(saved.error);

      const url = URL.createObjectURL(blob);
      setDownload({ url, name });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      if (skipped.length) setWarning(`Could not add: ${skipped.join(", ")}. The rest of the report is complete.`);
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The report could not be created. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (step === "done" && download) {
    return (
      <div className="space-y-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <FormAlert kind="success">Report created and saved. The download should start by itself.</FormAlert>
        {warning && <FormAlert kind="info">{warning}</FormAlert>}
        <div className="flex flex-wrap gap-2">
          <a href={download.url} download={download.name}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep">
            <Download className="size-4" /> Download again
          </a>
          <a href={`/products/${productId}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy hover:bg-surface">
            Back to product
          </a>
        </div>
      </div>
    );
  }

  if (step === "preview") {
    return (
      <div className="space-y-4">
        {error && <FormAlert kind="error">{error}</FormAlert>}
        <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Preview</p>
          <h2 className="mt-1 text-lg font-semibold">Warranty Claim Report</h2>
          <dl className="mt-3 divide-y divide-line">
            <P label="Customer" value={`${context.owner.name}\n${context.owner.email}`} />
            <P label="Product" value={[context.product.name, context.product.brand, context.product.model].filter(Boolean).join(" · ")} />
            <P label="Purchase" value={[context.purchase.date, context.purchase.price, context.purchase.seller].filter((x) => x && x !== "—").join(" · ")} />
            <P label="Warranty" value={context.warranty ? `${context.warranty.status} · ends ${context.warranty.end}` : "No warranty details recorded"} />
            <P label="Problem since" value={fields.issue_date ? formatDate(fields.issue_date) : ""} />
            <P label="Requested" value={fields.requested_resolution} />
            <P label="Description" value={fields.issue_description} />
            <P label="Additional notes" value={fields.additional_notes} />
            <P label="Attached copies" value={context.attachments.map((a) => a.label).join("\n") || "None"} />
          </dl>
        </div>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setStep("edit")} disabled={Boolean(busy)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-white px-5 text-sm font-medium text-navy hover:bg-surface">
            <Pencil className="size-4" /> Change
          </button>
          <button type="button" onClick={generate} disabled={Boolean(busy)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
            {busy ?? "Create PDF"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        toPreview();
      }}
    >
      {error && <FormAlert kind="error">{error}</FormAlert>}
      <section className="grid gap-4 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <TextareaField id="issue_description" label="What is wrong? *" rows={5} maxLength={5000} required
            value={fields.issue_description} onChange={set("issue_description")}
            placeholder="Describe the fault: what happens, when, and what you already tried." />
        </div>
        <Field id="issue_date" label="Problem started on" type="date" max={todayISO()}
          value={fields.issue_date} onChange={set("issue_date")} />
        <SelectField id="requested_resolution" label="What do you ask for?" options={RESOLUTIONS}
          value={fields.requested_resolution} onChange={set("requested_resolution")} />
        <div className="sm:col-span-2">
          <TextareaField id="additional_notes" label="Additional notes" maxLength={5000}
            value={fields.additional_notes} onChange={set("additional_notes")}
            placeholder="Serial number, earlier repairs, how to reach you…" />
        </div>
      </section>
      <p className="text-sm text-muted-foreground">
        The report also includes your name and email, the product, purchase and warranty details
        {context.attachments.length ? ", and copies of: " + context.attachments.map((a) => a.label.toLowerCase()).join(", ") : ""}.
      </p>
      <div className="flex justify-end">
        <button type="submit" disabled={Boolean(busy)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />} Preview
        </button>
      </div>
    </form>
  );
}
