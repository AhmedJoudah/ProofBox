import type { OcrEngine, OcrProgress, OcrResult } from "./engine";

/**
 * Tesseract.js engine (free, runs entirely in the browser: the receipt image
 * is not sent to any OCR service). On first use the browser downloads the
 * Tesseract program and the Turkish + English language data (a few MB) from
 * the jsDelivr CDN; later scans use the browser cache.
 */
export const tesseractEngine: OcrEngine = {
  name: "tesseract.js",

  async recognize(pages: HTMLCanvasElement[], onProgress: (p: OcrProgress) => void): Promise<OcrResult> {
    const { createWorker } = await import("tesseract.js");
    let pageIndex = 0;

    onProgress({ stage: "loading", progress: 0.02, message: "Loading the text reader…" });
    const worker = await createWorker(["tur", "eng"], 1, {
      logger: (m) => {
        if (m.status === "recognizing text") {
          const share = (pageIndex + m.progress) / pages.length;
          onProgress({ stage: "reading", progress: 0.15 + 0.85 * share, message: "Reading the receipt…" });
        } else if (m.status.startsWith("loading")) {
          onProgress({ stage: "loading", progress: 0.02 + 0.1 * (m.progress || 0), message: "Loading the text reader…" });
        }
      },
    });

    try {
      // PSM 4 = single column of text of variable sizes: matches receipt layout.
      // preserve_interword_spaces keeps the gap between item name and price.
      await worker.setParameters({
        tessedit_pageseg_mode: "4" as never,
        preserve_interword_spaces: "1",
      });
      const texts: string[] = [];
      let confidenceSum = 0;
      for (pageIndex = 0; pageIndex < pages.length; pageIndex++) {
        const { data } = await worker.recognize(pages[pageIndex]);
        texts.push(data.text);
        confidenceSum += data.confidence;
      }
      return {
        text: texts.join("\n\n").trim(),
        confidence: pages.length ? confidenceSum / pages.length : 0,
        pages: pages.length,
        engine: "tesseract.js",
      };
    } finally {
      await worker.terminate();
    }
  },
};
