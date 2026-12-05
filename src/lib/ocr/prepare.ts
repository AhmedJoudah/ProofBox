/**
 * Turns an uploaded receipt (image or PDF) into page images for OCR.
 * Browser only.
 */

export const MAX_PDF_PAGES = 3;
/** Long side in pixels: small photos are enlarged, huge phone photos reduced (speed). */
const TARGET_MIN = 1400;
const TARGET_MAX = 2400;

function scaleFor(width: number, height: number): number {
  const long = Math.max(width, height);
  if (long < TARGET_MIN) return TARGET_MIN / long;
  if (long > TARGET_MAX) return TARGET_MAX / long;
  return 1;
}

/** Draws the image on a white canvas in greyscale at a size Tesseract reads well. */
async function imageToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const s = scaleFor(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * s);
  canvas.height = Math.round(bitmap.height * s);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = "grayscale(1) contrast(1.25)";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Renders the first pages of a PDF to canvases (PDF.js, in the browser). */
export async function pdfToCanvases(blob: Blob): Promise<{ canvases: HTMLCanvasElement[]; totalPages: number }> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" }
    );
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const doc = await task.promise;
  const canvases: HTMLCanvasElement[] = [];
  try {
    const count = Math.min(doc.numPages, MAX_PDF_PAGES);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, scaleFor(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      canvases.push(canvas);
    }
    return { canvases, totalPages: doc.numPages };
  } finally {
    await task.destroy();
  }
}

export async function prepareForOcr(
  blob: Blob,
  mimeType: string
): Promise<{ pages: HTMLCanvasElement[]; skippedPages: number }> {
  if (mimeType === "application/pdf") {
    const { canvases, totalPages } = await pdfToCanvases(blob);
    return { pages: canvases, skippedPages: Math.max(0, totalPages - canvases.length) };
  }
  return { pages: [await imageToCanvas(blob)], skippedPages: 0 };
}
