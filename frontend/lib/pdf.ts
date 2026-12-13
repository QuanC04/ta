/**
 * Reading a PDF in the browser: pages with a text layer are read with pdf.js, scanned
 * pages are rendered, cleaned up and read by Tesseract OCR. Both libraries are loaded
 * only when this module is used, from files in public/vendor/ (no CDN, works offline).
 */

import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Worker as OcrWorker } from "tesseract.js";
import type { DocumentPage } from "./api";

/** A page with fewer text lines than this is treated as a scan. */
const MIN_TEXT_LINES = 3;
/** Width the page is rendered at for OCR (about 250 dpi for A4). */
const OCR_WIDTH_PX = 2000;

export type ReadMode = "auto" | "text" | "ocr";

export interface ReadProgress {
  page: number;
  done: number;
  total: number;
  stage: "text" | "ocr";
}

export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  // pdf.js takes ownership of the buffer it is given: pass a copy so the caller can reuse it.
  return pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) }).promise;
}

interface TextItemLike {
  str: string;
  hasEOL?: boolean;
  transform: number[];
}

/** Text layer of one page, one string per visual line. */
async function textLines(doc: PDFDocumentProxy, pageNumber: number): Promise<string[]> {
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;
  for (const raw of content.items) {
    if (!("str" in raw)) continue;
    const item = raw as TextItemLike;
    const y = item.transform[5];
    if (lastY !== null && Math.abs(y - lastY) > 2 && current.trim()) {
      lines.push(current);
      current = "";
    }
    current += item.str;
    lastY = y;
    if (item.hasEOL) {
      if (current.trim()) lines.push(current);
      current = "";
    }
  }
  if (current.trim()) lines.push(current);
  return lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** Otsu's threshold: the grey level that best separates ink from paper. */
function otsu(histogram: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];
  let sumBack = 0;
  let weightBack = 0;
  let best = 0;
  let threshold = 128;
  for (let i = 0; i < 256; i++) {
    weightBack += histogram[i];
    if (weightBack === 0) continue;
    const weightFore = total - weightBack;
    if (weightFore === 0) break;
    sumBack += i * histogram[i];
    const meanBack = sumBack / weightBack;
    const meanFore = (sum - sumBack) / weightFore;
    const between = weightBack * weightFore * (meanBack - meanFore) ** 2;
    if (between > best) {
      best = between;
      threshold = i;
    }
  }
  return threshold;
}

/**
 * Grey, then pure black and white. Scans of books often show the faint text of the
 * other side of the page; it is lighter than real ink and ends up white.
 */
function binarize(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const histogram = new Uint32Array(256);
  const grey = new Uint8Array(px.length / 4);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    grey[j] = g;
    histogram[g]++;
  }
  const threshold = otsu(histogram, grey.length);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = grey[j] <= threshold ? 0 : 255;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
}

let ocrWorker: Promise<OcrWorker> | null = null;

function getOcrWorker(): Promise<OcrWorker> {
  ocrWorker ??= import("tesseract.js").then(({ createWorker }) =>
    createWorker("eng", 1, {
      workerPath: "/vendor/tesseract/worker.min.js",
      corePath: "/vendor/tesseract/core",
      langPath: "/vendor/tesseract/lang",
    }),
  );
  return ocrWorker;
}

/** Frees the OCR worker (about 100-300 MB) when the import screen closes. */
export async function releaseOcr(): Promise<void> {
  const worker = ocrWorker;
  ocrWorker = null;
  if (worker) await (await worker).terminate();
}

/**
 * Drops lines that are mostly noise (specks, leftovers of pictures read as text). Digits
 * count as text: "L Yes, it's 4312 11057." is a real line.
 */
function looksLikeText(line: string): boolean {
  const chars = line.replace(/\s/g, "").length;
  const letters = (line.match(/[A-Za-z]/g) ?? []).length;
  const alnum = (line.match(/[A-Za-z0-9]/g) ?? []).length;
  return letters >= 1 && alnum / chars >= 0.6;
}

/** Fixes Tesseract's usual slips on printed English. */
function cleanOcrLine(line: string): string {
  return (
    line
      // A lone capital I is often read as a bar: "can | help", "| think", "sounds like |".
      // (A bar that was really a speck becomes a stray "I": easier to delete than a lost word.)
      .replace(/(^|\s)\|(?=\s|'|’|$)/g, "$1I")
      // Specks at the end of a line: "Leo? }", "to you? [".
      .replace(/\s+[[\]{}:;~_]+$/, "")
  );
}

/** Renders one page, cleans it up and reads it with OCR. */
export async function ocrLines(doc: PDFDocumentProxy, pageNumber: number): Promise<string[]> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(4, Math.max(1.5, OCR_WIDTH_PX / base.width)) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  binarize(canvas);
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(canvas);
  canvas.width = canvas.height = 0; // release the bitmap memory now
  return data.text
    .split("\n")
    .map((l) => cleanOcrLine(l.replace(/\s+/g, " ").trim()))
    .filter(looksLikeText);
}

/**
 * Reads pages `from`..`to` (1-based, inclusive). In "auto" mode a page is read from its
 * text layer when it has one, and by OCR otherwise.
 */
export async function readPages(
  doc: PDFDocumentProxy,
  from: number,
  to: number,
  mode: ReadMode,
  onProgress: (progress: ReadProgress) => void,
  signal?: AbortSignal,
): Promise<DocumentPage[]> {
  const pages: DocumentPage[] = [];
  const total = to - from + 1;
  for (let page = from; page <= to; page++) {
    signal?.throwIfAborted();
    const done = page - from;
    let lines: string[] = [];
    let source: DocumentPage["source"] = "text";
    if (mode !== "ocr") {
      onProgress({ page, done, total, stage: "text" });
      lines = await textLines(doc, page);
    }
    if (mode === "ocr" || (mode === "auto" && lines.length < MIN_TEXT_LINES)) {
      onProgress({ page, done, total, stage: "ocr" });
      signal?.throwIfAborted();
      lines = await ocrLines(doc, page);
      source = "ocr";
    }
    pages.push({ page, source, lines });
  }
  return pages;
}
