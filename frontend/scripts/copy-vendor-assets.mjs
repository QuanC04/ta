// Copies the PDF and OCR runtime files from node_modules into public/vendor/, so the
// browser loads them from this app (works offline, no CDN). Runs before dev and build.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const out = join(import.meta.dirname, "..", "public", "vendor");

function copy(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

copy(join(pkgDir("pdfjs-dist"), "build", "pdf.worker.min.mjs"), join(out, "pdfjs", "pdf.worker.min.mjs"));
const tesseractDir = pkgDir("tesseract.js");
copy(join(tesseractDir, "dist", "worker.min.js"), join(out, "tesseract", "worker.min.js"));

// Resolve the worker's own dependency: pnpm may not expose it at the app root.
const coreDir = dirname(require.resolve("tesseract.js-core/package.json", { paths: [tesseractDir] }));
// Only the LSTM cores: the app always runs Tesseract in its default LSTM-only mode.
for (const file of readdirSync(coreDir).filter((f) => /-lstm\.(wasm\.js|js|wasm)$/.test(f))) {
  copy(join(coreDir, file), join(out, "tesseract", "core", file));
}

copy(
  join(pkgDir("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"),
  join(out, "tesseract", "lang", "eng.traineddata.gz"),
);
console.log("vendor assets copied to public/vendor");
