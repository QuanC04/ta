"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import type { DocumentPage } from "@/lib/api";
import { openPdf, type ReadMode, type ReadProgress, readPages, releaseOcr } from "@/lib/pdf";

export interface PdfReadResult {
  fileName: string;
  pages: DocumentPage[];
  /** Still open, so single pages can be read again with OCR. */
  doc: PDFDocumentProxy;
}

const MODES: { value: ReadMode; label: string; hint: string }[] = [
  { value: "auto", label: "Tự động", hint: "trang có chữ thì đọc thẳng, trang ảnh thì OCR" },
  { value: "ocr", label: "OCR tất cả", hint: "khi chữ gốc bị lỗi font hoặc thiếu chữ trong ảnh" },
  { value: "text", label: "Chỉ chữ gốc", hint: "nhanh nhất, bỏ qua trang ảnh" },
];

/** Pick a PDF, choose the pages, read them (text layer or OCR) with progress. */
export function PdfReader({ onRead }: { onRead: (result: PdfReadResult) => void }) {
  const [file, setFile] = useState<{ name: string; doc: PDFDocumentProxy } | null>(null);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [mode, setMode] = useState<ReadMode>("auto");
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abort.current?.abort();
      void releaseOcr();
    },
    [],
  );

  const choose = async (picked: File | undefined) => {
    if (!picked) return;
    setError(null);
    try {
      const doc = await openPdf(await picked.arrayBuffer());
      setFile({ name: picked.name, doc });
      setFrom(1);
      setTo(doc.numPages);
    } catch {
      setError("Không mở được file này. File có phải PDF không, hay đang đặt mật khẩu?");
    }
  };

  const read = async () => {
    if (!file) return;
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    try {
      const pages = await readPages(file.doc, from, to, mode, setProgress, controller.signal);
      onRead({ fileName: file.name, pages, doc: file.doc });
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(`Đọc PDF thất bại: ${err instanceof Error ? err.message : "lỗi không rõ"}`);
      }
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  const pageCount = file?.doc.numPages ?? 0;
  const validRange = from >= 1 && to <= pageCount && from <= to;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="font-semibold">Nhập lời thoại từ PDF</h2>
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-zinc-300 p-6 text-center hover:border-indigo-400 dark:border-zinc-700">
        <span className="font-medium">{file ? file.name : "Chọn file PDF"}</span>
        <span className="text-sm text-zinc-500">
          {file ? `${pageCount} trang · bấm để chọn file khác` : "File được đọc ngay trên máy bạn, không gửi đi đâu"}
        </span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={progress !== null}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>

      {file && (
        <>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex flex-col gap-1">
              Từ trang
              <NumberInput value={from} max={pageCount} onChange={setFrom} />
            </label>
            <label className="flex flex-col gap-1">
              Đến trang
              <NumberInput value={to} max={pageCount} onChange={setTo} />
            </label>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1">Cách đọc</legend>
              <div className="flex flex-wrap gap-1">
                {MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    title={m.hint}
                    onClick={() => setMode(m.value)}
                    className={`rounded-lg border px-2.5 py-1 ${
                      mode === m.value
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
          <p className="text-xs text-zinc-500">{MODES.find((m) => m.value === mode)?.hint}. OCR mất khoảng 2–6 giây mỗi trang.</p>

          {progress ? (
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className="h-full bg-indigo-600 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
              <span className="text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                {progress.stage === "ocr" ? "OCR" : "Đọc chữ"} trang {progress.page} ({progress.done + 1}/{progress.total})
              </span>
              <button type="button" onClick={() => abort.current?.abort()} className="text-sm text-red-600 hover:underline">
                Dừng
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!validRange}
              onClick={() => void read()}
              className="self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Đọc {validRange ? `${to - from + 1} trang` : ""}
            </button>
          )}
        </>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function NumberInput({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  return (
    <input
      type="number"
      min={1}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-20 rounded-lg border border-zinc-300 bg-transparent px-2 py-1 tabular-nums dark:border-zinc-700"
    />
  );
}
