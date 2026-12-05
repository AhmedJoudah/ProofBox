"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCcw, ScanText } from "lucide-react";
import { extractReceipt, looksReadable, type ExtractedReceipt } from "@/lib/ocr/extract";
import { prepareForOcr, MAX_PDF_PAGES } from "@/lib/ocr/prepare";
import { tesseractEngine } from "@/lib/ocr/tesseract-engine";
import type { OcrProgress } from "@/lib/ocr/engine";
import { saveOcrResult } from "@/app/(app)/receipts/actions";
import { ReviewForm } from "./review-form";

type State =
  | { kind: "scanning"; progress: OcrProgress }
  | { kind: "done"; text: string; extracted: ExtractedReceipt; note?: string }
  | { kind: "unreadable"; text: string }
  | { kind: "error"; message: string };

/**
 * Runs OCR in the browser on the stored receipt, then shows the review form.
 * If the receipt was scanned before, the saved text is reused (no new scan).
 */
export function ReceiptScanner({
  receiptId,
  fileUrl,
  mimeType,
  savedText,
  today,
}: {
  receiptId: string;
  fileUrl: string;
  mimeType: string;
  savedText: string | null;
  today: string;
}) {
  const [state, setState] = useState<State>(() =>
    savedText
      ? { kind: "done", text: savedText, extracted: extractReceipt(savedText, today), note: "Using the text from the earlier scan." }
      : { kind: "scanning", progress: { stage: "preparing", progress: 0, message: "Opening the receipt…" } }
  );
  const started = useRef(false);

  const scan = useCallback(async () => {
    setState({ kind: "scanning", progress: { stage: "preparing", progress: 0, message: "Opening the receipt…" } });
    try {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error("download");
      const blob = await res.blob();
      setState({ kind: "scanning", progress: { stage: "preparing", progress: 0.01, message: "Preparing the image…" } });
      const { pages, skippedPages } = await prepareForOcr(blob, mimeType);
      const result = await tesseractEngine.recognize(pages, (p) => setState({ kind: "scanning", progress: p }));
      const ok = looksReadable(result.text, result.confidence);
      await saveOcrResult(receiptId, { text: result.text, ok });
      if (!ok) return setState({ kind: "unreadable", text: result.text });
      setState({
        kind: "done",
        text: result.text,
        extracted: extractReceipt(result.text, today),
        note: skippedPages ? `Only the first ${MAX_PDF_PAGES} pages were read.` : undefined,
      });
    } catch (e) {
      console.error("[ocr]", e);
      await saveOcrResult(receiptId, { text: "", ok: false }).catch(() => {});
      setState({
        kind: "error",
        message: "The receipt could not be scanned. Check your internet connection (the text reader is downloaded on first use) and try again.",
      });
    }
  }, [fileUrl, mimeType, receiptId, today]);

  useEffect(() => {
    if (!savedText && !started.current) {
      started.current = true;
      void scan();
    }
  }, [savedText, scan]);

  const manualLink = (
    <Link href={`/products/new?receipt=${receiptId}`} className="font-medium text-brand-deep hover:underline">
      enter the details yourself
    </Link>
  );

  if (state.kind === "scanning") {
    const pct = Math.round(state.progress.progress * 100);
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-center" aria-live="polite">
        <span className="mx-auto inline-flex size-12 animate-pulse items-center justify-center rounded-xl bg-brand-light text-brand-deep">
          <ScanText className="size-6" />
        </span>
        <p className="mt-4 font-medium text-navy">{state.progress.message}</p>
        <div className="mx-auto mt-4 h-2 max-w-sm overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${Math.max(3, pct)}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{pct}% · this usually takes 5–30 seconds. The image stays on your device.</p>
      </div>
    );
  }

  if (state.kind === "error" || state.kind === "unreadable") {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">{state.kind === "error" ? "Scan failed" : "We could not read this receipt"}</p>
            <p className="mt-1">
              {state.kind === "error"
                ? state.message
                : "The text is too blurry, dark or small to read. Try a sharper, well-lit photo taken straight from above,"}{" "}
              or {manualLink}.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void scan()}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy hover:bg-surface">
          <RotateCcw className="size-4" /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-light px-4 py-3 text-sm text-navy">
        <span>
          Scan complete. Nothing is saved until you press <strong>Save</strong>.
          {state.note ? ` ${state.note}` : ""}
        </span>
        <button type="button" onClick={() => void scan()} className="inline-flex items-center gap-1.5 font-medium text-brand-deep hover:underline">
          <RotateCcw className="size-3.5" /> Scan again
        </button>
      </div>

      <ReviewForm key={state.text} receiptId={receiptId} extracted={state.extracted} />

      <details className="rounded-2xl border border-line bg-white p-5">
        <summary className="cursor-pointer text-sm font-medium text-navy">Show the recognised text</summary>
        <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-surface p-3 font-mono text-xs text-ink">{state.text}</pre>
      </details>
    </div>
  );
}
