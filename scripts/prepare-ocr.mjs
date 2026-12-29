import { copyFileSync, mkdirSync } from "node:fs";
import { basename } from "node:path";

// Serve the engine and Hebrew model locally. No remote OCR worker or CDN requests.
mkdirSync("public/ocr", { recursive: true });
for (const asset of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/heb/4.0.0/heb.traineddata.gz",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  copyFileSync(`node_modules/${asset}`, `public/ocr/${basename(asset)}`);
}
