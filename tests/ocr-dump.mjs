// Prints the raw Tesseract.js text for each sample receipt (same settings as the app).
// Run: node tests/ocr-dump.mjs
import { createWorker } from "tesseract.js";
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "test-data", "receipts");
const worker = await createWorker(["tur", "eng"]);
await worker.setParameters({ tessedit_pageseg_mode: "4", preserve_interword_spaces: "1" });
for (const f of readdirSync(dir).filter((f) => f.endsWith(".png"))) {
  const { data } = await worker.recognize(join(dir, f));
  console.log(`===== ${f} (confidence ${Math.round(data.confidence)}) =====`);
  console.log(data.text);
}
await worker.terminate();
