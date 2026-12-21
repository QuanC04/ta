"use client";

import Link from "next/link";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  createFolderDocument,
  deleteFolderDocument,
  type DocumentPage,
  type DocumentSegment,
  type Folder,
  type FolderDocument,
  type FolderDocumentSummary,
  getFolderDocument,
  listFolderDocuments,
  listFolders,
  listTracks,
  listTranscriptSummaries,
  saveTranscript,
  type Track,
  type TranscriptSummary,
  updateFolderDocument,
} from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { ocrLines } from "@/lib/pdf";
import { transcriptHref } from "@/lib/search";
import { playlistOf } from "@/lib/sort";
import { autoSegments, linesToTranscript, segmentLines } from "@/lib/transcript";
import { PdfReader } from "./PdfReader";
import { flattenPages, SplitEditor } from "./SplitEditor";
import { BackLink } from "../ui/BackLink";
import { linkClass } from "../ui/link-styles";

/** Delay before the split is saved after the last change. */
const AUTOSAVE_MS = 800;

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Có lỗi xảy ra.");

/**
 * Transcripts of a folder from one PDF: read the PDF once, split it into one script per
 * track, then create the tracks' transcripts.
 */
export function FolderTranscripts({ folderId }: { folderId: number }) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [summaries, setSummaries] = useState<TranscriptSummary[]>([]);
  const [documents, setDocuments] = useState<FolderDocumentSummary[]>([]);
  const [doc, setDoc] = useState<FolderDocument | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [reOcrPage, setReOcrPage] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [created, setCreated] = useState<{ trackId: number; lines: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    Promise.all([listFolders(), listTracks(), listTranscriptSummaries(), listFolderDocuments(folderId)])
      .then(([folders, allTracks, sums, docs]) => {
        if (cancelled) return;
        const found = folders.find((f) => f.id === folderId) ?? null;
        setFolder(found);
        if (!found) setError("Không tìm thấy thư mục.");
        setTracks(playlistOf(allTracks, folderId));
        setSummaries(sums);
        setDocuments(docs);
      })
      .catch((e: unknown) => !cancelled && setError(errorText(e)));
    return () => {
      cancelled = true;
      window.clearTimeout(saveTimer.current);
    };
  }, [folderId]);

  const persist = (next: FolderDocument) => {
    setDoc(next);
    setCreated(null);
    setSaveState("saving");
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      updateFolderDocument(next.id, next.content).then(
        () => setSaveState("saved"),
        () => setSaveState("error"),
      );
    }, AUTOSAVE_MS);
  };

  const onRead = async ({ fileName, pages, doc: opened }: { fileName: string; pages: DocumentPage[]; doc: PDFDocumentProxy }) => {
    setError(null);
    try {
      const lines = pages.flatMap((p) => p.lines);
      if (lines.length === 0) throw new ApiError("Không đọc được chữ nào trong các trang đã chọn.", 0);
      const saved = await createFolderDocument(folderId, fileName, { pages, segments: autoSegments(lines) });
      setDoc(saved);
      setPdf(opened);
      setDocuments((d) => [saved, ...d]);
      toast.success(`Đã lưu kết quả đọc "${fileName}"`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const open = async (id: number) => {
    setError(null);
    try {
      setDoc(await getFolderDocument(id));
      setPdf(null);
      setCreated(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const remove = async (summary: FolderDocumentSummary) => {
    if (!window.confirm(`Xóa kết quả đọc "${summary.fileName}"? Lời thoại đã tạo cho các bài vẫn được giữ.`)) return;
    try {
      await deleteFolderDocument(summary.id);
      setDocuments((d) => d.filter((x) => x.id !== summary.id));
      if (doc?.id === summary.id) setDoc(null);
      toast.success(`Đã xóa kết quả đọc "${summary.fileName}"`);
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  /** Reads one page again with OCR; segment starts after it move by the change in line count. */
  const reOcr = async (pageNumber: number) => {
    if (!doc || !pdf) return;
    setReOcrPage(pageNumber);
    try {
      const fresh = await ocrLines(pdf, pageNumber);
      const { pages, segments } = doc.content;
      let first = 0;
      for (const p of pages) {
        if (p.page === pageNumber) break;
        first += p.lines.length;
      }
      const old = pages.find((p) => p.page === pageNumber)!.lines.length;
      const delta = fresh.length - old;
      const nextSegments = segments
        .map((s) => ({ ...s, start: s.start >= first + old ? s.start + delta : Math.min(s.start, first) }))
        .filter((s, i, all) => i === 0 || s.start !== all[i - 1].start);
      persist({
        ...doc,
        content: {
          pages: pages.map((p) => (p.page === pageNumber ? { ...p, source: "ocr", lines: fresh } : p)),
          segments: nextSegments,
        },
      });
    } catch {
      setError(`OCR trang ${pageNumber} thất bại.`);
    } finally {
      setReOcrPage(null);
    }
  };

  const createTranscripts = async () => {
    if (!doc) return;
    const texts = doc.content.pages.flatMap((p) => p.lines);
    const jobs = doc.content.segments
      .map((s, i) => ({ segment: s, lines: segmentLines(texts, doc.content.segments, i) }))
      .filter(({ segment }) => !segment.skip && segment.trackId !== null);
    const replacing = jobs.filter(({ segment }) => summaries.some((s) => s.trackId === segment.trackId));
    if (
      replacing.length > 0 &&
      !window.confirm(
        `Thay lời thoại đang có của: ${replacing.map(({ segment }) => tracks.find((t) => t.id === segment.trackId)?.title).join(", ")}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const results = [];
      for (const { segment, lines } of jobs) {
        const transcript = linesToTranscript(lines);
        await saveTranscript(segment.trackId!, segment.label, transcript);
        results.push({ trackId: segment.trackId!, lines: transcript.length });
      }
      setCreated(results);
      toast.success(`Đã lưu lời thoại cho ${results.length} bài`);
      setSummaries(await listTranscriptSummaries());
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const segments: DocumentSegment[] = doc?.content.segments ?? [];
  const duplicates = segments
    .filter((s) => !s.skip && s.trackId)
    .some((s, i, all) => all.findIndex((x) => x.trackId === s.trackId) !== i);
  const ready = segments.filter((s) => !s.skip && s.trackId).length;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/">Thư viện bài nghe</BackLink>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Lời thoại · {folder?.name ?? "…"}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Một file PDF cho cả thư mục: đọc một lần, chia thành từng đoạn rồi ghép mỗi đoạn với file MP3 của nó.
          {tracks.length > 0 && ` Thư mục có ${tracks.length} bài, ${summaries.filter((s) => tracks.some((t) => t.id === s.trackId)).length} bài đã có lời thoại.`}
        </p>
      </header>

      {error && <p className="rounded-control bg-danger-soft px-4 py-3 text-danger-strong">{error}</p>}

      {!doc && folder && (
        <>
          <PdfReader onRead={(r) => void onRead(r)} />
          {documents.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-semibold">PDF đã đọc trước đó</h2>
              {documents.map((d) => (
                <div key={d.id} className="flex items-center gap-3 rounded-control border border-line bg-surface px-4 py-2 text-sm">
                  <span className="flex-1 truncate">{d.fileName}</span>
                  <span className="text-xs text-ink-muted">{new Date(d.updatedAt).toLocaleString("vi-VN")}</span>
                  <button type="button" onClick={() => void open(d.id)} className={linkClass}>
                    Mở để chia bài
                  </button>
                  <button type="button" onClick={() => void remove(d)} className="text-ink-faint hover:text-danger-strong">
                    Xóa
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}

      {doc && (
        <>
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-control border border-line bg-surface/95 px-4 py-3 text-sm shadow-soft backdrop-blur">
            <button type="button" onClick={() => setDoc(null)} className="text-ink-muted hover:underline">
              ← Chọn PDF khác
            </button>
            <span className="truncate font-medium">{doc.fileName}</span>
            <span className="text-xs text-ink-muted">
              {saveState === "saving" ? "Đang lưu…" : saveState === "error" ? "Chưa lưu được cách chia" : "Đã lưu cách chia"}
            </span>
            <span className="ml-auto text-xs text-ink-muted">
              {ready} đoạn đã ghép MP3{duplicates && " · có MP3 bị gán cho 2 đoạn"}
            </span>
            <button
              type="button"
              disabled={busy || ready === 0 || duplicates}
              onClick={() => void createTranscripts()}
              className="rounded-control bg-accent px-3 py-1.5 font-semibold text-on-accent shadow-soft lift disabled:opacity-50"
            >
              {busy ? "Đang tạo…" : "Tạo lời thoại"}
            </button>
          </div>

          {created && (
            <div className="rounded-control bg-success-soft px-4 py-3 text-sm text-success-ink">
              Bước tiếp theo: soát chữ và khớp thời gian cho từng bài.
              <ul className="mt-2 flex flex-col gap-1">
                {created.map((c) => (
                  <li key={c.trackId}>
                    <Link href={transcriptHref(c.trackId)} className="font-medium underline">
                      {tracks.find((t) => t.id === c.trackId)?.title}
                    </Link>{" "}
                    · {c.lines} dòng
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tracks.length === 0 && (
            <p className="text-sm text-honey-strong">Thư mục chưa có file MP3 nào. Tải MP3 vào thư mục trước rồi quay lại ghép.</p>
          )}

          <SplitEditor
            lines={flattenPages(doc.content.pages)}
            segments={segments}
            tracks={tracks}
            withTranscript={new Set(summaries.map((s) => s.trackId))}
            onChange={(next) => persist({ ...doc, content: { ...doc.content, segments: next } })}
            onReOcr={pdf ? (page) => void reOcr(page) : undefined}
            reOcrPage={reOcrPage}
          />
        </>
      )}
    </div>
  );
}
