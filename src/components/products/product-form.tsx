"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FileText } from "lucide-react";
import type { ProductFormState } from "@/app/(app)/products/actions";
import type { ProductValues } from "@/lib/products/input";
import { CATEGORIES, CURRENCIES } from "@/lib/catalog";
import { addMonthsISO, todayISO } from "@/lib/warranty";
import { formatDate } from "@/lib/format";
import { Field, FormAlert, SelectField, SubmitButton, TextareaField } from "@/components/auth/form-parts";
import { ImagePicker } from "./image-picker";
import { DocumentPicker } from "./document-picker";

type Props = {
  action: (prev: ProductFormState, form: FormData) => Promise<ProductFormState>;
  initial: ProductValues;
  userId: string;
  imageUrl?: string | null;
  receipt?: { id: string; filename: string } | null;
  submitLabel: string;
  cancelHref: string;
  /** Household members (Plus only); the field is left out when not given. */
  members?: { value: string; label: string }[];
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function ProductForm({ action, initial, userId, imageUrl, receipt, submitLabel, cancelHref, members }: Props) {
  const [state, formAction, pending] = useActionState<ProductFormState, FormData>(action, {});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [docBusy, setDocBusy] = useState(false);
  const uploading = photoBusy || docBusy;
  const v = state.values ?? initial;

  // warranty fields are controlled so the end date can be previewed live
  const [purchaseDate, setPurchaseDate] = useState(initial.purchase_date ?? "");
  const [wStart, setWStart] = useState(initial.warranty_start ?? "");
  const [wMonths, setWMonths] = useState(initial.warranty_months ?? "");
  const [wEnd, setWEnd] = useState(initial.warranty_expiration ?? "");

  const months = Number(wMonths);
  const effectiveStart = wStart || purchaseDate;
  const computedEnd =
    Number.isInteger(months) && months >= 1 && months <= 600 && effectiveStart ? addMonthsISO(effectiveStart, months) : "";

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.error && (
        <FormAlert kind="error">
          {state.error}
          {state.upgrade && (
            <> <Link href="/plans" className="font-semibold underline">See ProofBox Plus</Link></>
          )}
        </FormAlert>
      )}

      {receipt && (
        <div className="flex items-center gap-2 rounded-xl bg-brand-light px-4 py-3 text-sm text-navy">
          <FileText className="size-4 shrink-0" />
          <span>
            Linked to receipt <strong className="font-semibold">{receipt.filename}</strong>
          </span>
          <input type="hidden" name="receipt_id" value={receipt.id} />
        </div>
      )}

      <Section title="Product">
        <div className="sm:col-span-2">
          <Field id="product_name" label="Product name *" required maxLength={200} defaultValue={v.product_name} placeholder="e.g. Washing machine" />
        </div>
        <Field id="brand" label="Brand" maxLength={100} defaultValue={v.brand} />
        <Field id="model" label="Model" maxLength={100} defaultValue={v.model} />
        <SelectField id="category" label="Category" options={CATEGORIES} defaultValue={v.category || "other"} />
        {members && (
          <SelectField id="member_id" label="Belongs to" options={[{ value: "", label: "Me / whole household" }, ...members]}
            defaultValue={v.member_id ?? ""} />
        )}
        <div className="sm:col-span-2">
          <ImagePicker
            userId={userId}
            initialPath={initial.image_path}
            initialUrl={imageUrl}
            onBusyChange={setPhotoBusy}
          />
        </div>
      </Section>

      <Section title="Purchase">
        <Field
          id="purchase_date"
          label="Purchase date"
          type="date"
          max={todayISO()}
          value={purchaseDate}
          onChange={(e) => setPurchaseDate(e.target.value)}
        />
        <Field id="seller_name" label="Store / seller" maxLength={200} defaultValue={v.seller_name} />
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <Field id="purchase_price" label="Price" inputMode="decimal" defaultValue={v.purchase_price} placeholder="1499.90" />
          <SelectField
            id="currency"
            label="Currency"
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
            defaultValue={v.currency || "TRY"}
          />
        </div>
        <Field id="invoice_number" label="Invoice / receipt number" maxLength={100} defaultValue={v.invoice_number} />
        <div className="sm:col-span-2">
          <TextareaField id="description" label="Notes" maxLength={2000} defaultValue={v.description} placeholder="Serial number, colour, where it is installed…" />
        </div>
      </Section>

      <Section
        title="Warranty"
        hint="Leave empty if the product has no warranty. Enter the length in months, or the end date if you only know that."
      >
        <Field
          id="warranty_start"
          label="Warranty start"
          type="date"
          value={wStart}
          onChange={(e) => setWStart(e.target.value)}
          hint="Empty = purchase date"
        />
        <Field
          id="warranty_months"
          label="Length (months)"
          type="number"
          min={1}
          max={600}
          step={1}
          inputMode="numeric"
          value={wMonths}
          onChange={(e) => setWMonths(e.target.value)}
          placeholder="e.g. 24"
        />
        <Field
          id="warranty_expiration"
          label="Warranty end"
          type="date"
          value={computedEnd || wEnd}
          disabled={Boolean(computedEnd)}
          onChange={(e) => setWEnd(e.target.value)}
          hint={computedEnd ? `Calculated: ${formatDate(computedEnd)}` : "Only needed if you don't know the length"}
        />
        <Field id="warranty_provider" label="Provider / manufacturer" maxLength={200} defaultValue={v.warranty_provider} />
        <div className="sm:col-span-2">
          <TextareaField id="warranty_terms" label="Warranty notes" maxLength={5000} defaultValue={v.warranty_terms} placeholder="What is covered, service phone number…" />
        </div>
        <div className="sm:col-span-2">
          <DocumentPicker
            userId={userId}
            name="warranty_document_path"
            initialPath={initial.warranty_document_path}
            onBusyChange={setDocBusy}
          />
        </div>
      </Section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-line bg-white px-5 text-[15px] font-medium text-navy hover:bg-surface"
        >
          Cancel
        </Link>
        <SubmitButton pending={pending} disabled={uploading} pendingText="Saving…" className="sm:w-auto sm:px-6">
          {uploading ? "Uploading file…" : submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
