/**
 * OCR engine contract. The rest of ProofBox only uses these types, so the
 * engine (today: Tesseract.js, running in the browser) can be swapped later
 * without touching the scan page or the extraction logic.
 */

export type OcrProgress = {
  stage: "loading" | "preparing" | "reading";
  /** 0..1 within the whole job */
  progress: number;
  message: string;
};

export type OcrResult = {
  text: string;
  /** 0..100, average over pages */
  confidence: number;
  pages: number;
  engine: string;
};

export interface OcrEngine {
  readonly name: string;
  /** Recognise text on one or more page images (already prepared). */
  recognize(pages: HTMLCanvasElement[], onProgress: (p: OcrProgress) => void): Promise<OcrResult>;
}
