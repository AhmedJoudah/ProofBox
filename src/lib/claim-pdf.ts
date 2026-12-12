/**
 * Builds the warranty claim report PDF in the browser (jsPDF).
 * DejaVu Sans is embedded so Turkish letters (ç ğ ı İ ö ş ü) print correctly.
 */
import type { jsPDF } from "jspdf";

export type ClaimInput = {
  issue_description: string;
  issue_date: string;
  requested_resolution: string;
  additional_notes: string;
};

export type ClaimContext = {
  owner: { name: string; email: string };
  product: {
    name: string;
    brand: string;
    model: string;
    category: string;
    description: string;
  };
  purchase: { date: string; price: string; seller: string; invoice: string };
  warranty: { start: string; end: string; length: string; provider: string; terms: string; status: string } | null;
  /** Signed links to the user's own files, embedded as images in the report. */
  attachments: { label: string; url: string; mime: string }[];
  /** ProofBox Plus "detailed" report: service history and warranty timing. */
  detailed?: {
    warrantyDaysLeft: string;
    service: { date: string; task: string; notes: string }[];
    openTasks: { due: string; task: string }[];
  };
};

const BRAND: [number, number, number] = [0, 157, 209]; // #009DD1
const NAVY: [number, number, number] = [7, 59, 87]; // #073B57
const INK: [number, number, number] = [38, 55, 70]; // #263746
const MUTED: [number, number, number] = [110, 125, 138];
const LINE: [number, number, number] = [227, 235, 240]; // #E3EBF0

const PAGE_W = 210;
const PAGE_H = 297;
const M = 18; // margin, mm
const CONTENT_W = PAGE_W - 2 * M;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function loadFonts(doc: jsPDF) {
  const [regular, bold] = await Promise.all(
    ["/fonts/DejaVuSans.ttf", "/fonts/DejaVuSans-Bold.ttf"].map(async (u) => {
      const r = await fetch(u);
      if (!r.ok) throw new Error("Font could not be loaded.");
      return toBase64(await r.arrayBuffer());
    })
  );
  doc.addFileToVFS("DejaVuSans.ttf", regular);
  doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
  doc.addFileToVFS("DejaVuSans-Bold.ttf", bold);
  doc.addFont("DejaVuSans-Bold.ttf", "DejaVu", "bold");
  doc.setFont("DejaVu", "normal");
}

/** Turns an attachment into JPEG page images (photos as they are; PDFs: first pages rendered). */
async function attachmentImages(a: { url: string; mime: string }): Promise<HTMLCanvasElement[]> {
  const res = await fetch(a.url);
  if (!res.ok) throw new Error("Attachment could not be downloaded.");
  const blob = await res.blob();
  if (a.mime === "application/pdf") {
    const { pdfToCanvases } = await import("@/lib/ocr/prepare");
    return (await pdfToCanvases(blob)).canvases;
  }
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return [c];
}

export async function buildClaimPdf(
  ctx: ClaimContext,
  claim: ClaimInput,
  meta: { reference: string; createdAt: Date }
): Promise<{ blob: Blob; skipped: string[] }> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  await loadFonts(doc);
  let y = M;

  const ensure = (h: number) => {
    if (y + h > PAGE_H - M - 8) {
      doc.addPage();
      y = M;
    }
  };

  const text = (s: string, x: number, size: number, color: [number, number, number], style: "normal" | "bold" = "normal") => {
    doc.setFont("DejaVu", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(s, x, y);
  };

  // ---- header ----
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, PAGE_W, 6, "F");
  y = M + 4;
  text("Warranty Claim Report", M, 20, NAVY, "bold");
  y += 7;
  text(
    `Reference ${meta.reference} · Prepared ${meta.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`,
    M, 9.5, MUTED
  );
  y += 4;
  doc.setDrawColor(...LINE);
  doc.line(M, y, PAGE_W - M, y);
  y += 8;

  const section = (title: string) => {
    ensure(16);
    text(title.toUpperCase(), M, 9, BRAND, "bold");
    y += 2;
    doc.setDrawColor(...LINE);
    doc.line(M, y, PAGE_W - M, y);
    y += 6;
  };

  const LABEL_W = 46;
  const row = (label: string, value: string) => {
    const v = value.trim() || "—";
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(v, CONTENT_W - LABEL_W) as string[];
    const h = lines.length * 4.8;
    ensure(h + 1.5);
    text(label, M, 9.5, MUTED);
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(lines, M + LABEL_W, y);
    y += h + 1.5;
  };

  const paragraph = (value: string) => {
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    for (const line of doc.splitTextToSize(value.trim() || "—", CONTENT_W) as string[]) {
      ensure(5);
      doc.text(line, M, y);
      y += 4.8;
    }
    y += 2;
  };

  section("Customer");
  row("Name", ctx.owner.name);
  row("Email", ctx.owner.email);
  y += 3;

  section("Product");
  row("Product", ctx.product.name);
  row("Brand / model", [ctx.product.brand, ctx.product.model].filter(Boolean).join(" "));
  row("Category", ctx.product.category);
  if (ctx.product.description) row("Details", ctx.product.description);
  y += 3;

  section("Purchase");
  row("Purchase date", ctx.purchase.date);
  row("Price", ctx.purchase.price);
  row("Store / seller", ctx.purchase.seller);
  row("Invoice number", ctx.purchase.invoice);
  y += 3;

  section("Warranty");
  if (ctx.warranty) {
    row("Status on report date", ctx.warranty.status);
    row("Start", ctx.warranty.start);
    row("Length", ctx.warranty.length);
    row("Ends", ctx.warranty.end);
    row("Provider", ctx.warranty.provider);
    if (ctx.warranty.terms) row("Notes", ctx.warranty.terms);
  } else {
    row("Warranty", "No warranty details recorded");
  }
  y += 3;

  section("Problem");
  row(
    "Problem noticed on",
    claim.issue_date
      ? new Date(claim.issue_date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      : ""
  );
  row("Requested resolution", claim.requested_resolution);
  y += 1;
  text("Description", M, 9.5, MUTED);
  y += 5;
  paragraph(claim.issue_description);
  if (claim.additional_notes.trim()) {
    text("Additional notes", M, 9.5, MUTED);
    y += 5;
    paragraph(claim.additional_notes);
  }

  if (ctx.detailed) {
    y += 3;
    section("Warranty timing");
    row("Days left on report date", ctx.detailed.warrantyDaysLeft);
    y += 3;
    section("Service and maintenance history");
    if (ctx.detailed.service.length === 0) paragraph("No maintenance or service has been recorded for this product.");
    for (const s of ctx.detailed.service) row(s.date, s.notes ? `${s.task} — ${s.notes}` : s.task);
    if (ctx.detailed.openTasks.length) {
      y += 2;
      text("Scheduled", M, 9.5, MUTED);
      y += 5;
      for (const t of ctx.detailed.openTasks) row(t.due, t.task);
    }
    y += 3;
  }

  section("Supporting documents");
  const skipped: string[] = [];
  const pages: { label: string; canvas: HTMLCanvasElement }[] = [];
  for (const a of ctx.attachments) {
    try {
      const canvases = await attachmentImages(a);
      canvases.forEach((c, i) => pages.push({ label: canvases.length > 1 ? `${a.label} (page ${i + 1})` : a.label, canvas: c }));
    } catch {
      skipped.push(a.label);
    }
  }
  if (pages.length === 0) paragraph(ctx.attachments.length ? "The attached documents could not be added." : "No documents attached.");
  else paragraph(pages.map((p) => `• ${p.label}`).join("\n") + "\n(copies on the following pages)");

  for (const p of pages) {
    doc.addPage();
    y = M + 4;
    text(p.label, M, 11, NAVY, "bold");
    y += 6;
    const maxW = CONTENT_W;
    const maxH = PAGE_H - y - M - 8;
    const ratio = Math.min(maxW / p.canvas.width, maxH / p.canvas.height);
    const w = p.canvas.width * ratio;
    const h = p.canvas.height * ratio;
    doc.addImage(p.canvas.toDataURL("image/jpeg", 0.82), "JPEG", M, y, w, h);
  }

  // ---- footer on every page ----
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`ProofBox warranty claim report · ${meta.reference}`, M, PAGE_H - 10);
    doc.text(`Page ${i} of ${total}`, PAGE_W - M, PAGE_H - 10, { align: "right" });
  }

  return { blob: doc.output("blob"), skipped };
}
