"use client";

import { usePreviewAudio } from "@/hooks/usePreviewAudio";
import type { DocumentPage, DocumentSegment, Track } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { estimatedSeconds, headingOf, lengthMismatch, segmentLines, wordCount } from "@/lib/transcript";

export interface FlatLine {
  text: string;
  page: number;
  source: DocumentPage["source"];
  firstOfPage: boolean;
}

export function flattenPages(pages: readonly DocumentPage[]): FlatLine[] {
  return pages.flatMap((p) =>
    p.lines.map((text, i) => ({ text, page: p.page, source: p.source, firstOfPage: i === 0 })),
  );
}

interface SplitEditorProps {
  lines: FlatLine[];
  segments: DocumentSegment[];
  tracks: Track[];
  /** tracks that already have a transcript (it would be replaced) */
  withTranscript: Set<number>;
  onChange: (segments: DocumentSegment[]) => void;
  /** Present while the PDF is still open: read one page again with OCR. */
  onReOcr?: (page: number) => void;
  reOcrPage: number | null;
}

/**
 * The read-out of a whole PDF, cut into segments (one per track script). Click a line to
 * start a new segment there; give each segment its MP3, or skip it.
 */
export function SplitEditor({ lines, segments, tracks, withTranscript, onChange, onReOcr, reOcrPage }: SplitEditorProps) {
  const preview = usePreviewAudio();
  const texts = lines.map((l) => l.text);
  /** track id → index of the segment it is given to */
  const assigned = new Map<number, number>();
  segments.forEach((s, i) => {
    if (!s.skip && s.trackId !== null && !assigned.has(s.trackId)) assigned.set(s.trackId, i);
  });

  const update = (index: number, change: Partial<DocumentSegment>) =>
    onChange(segments.map((s, i) => (i === index ? { ...s, ...change } : s)));

  const splitAt = (lineIndex: number) => {
    const at = segments.findIndex((s) => s.start > lineIndex);
    const next = [...segments];
    next.splice(at < 0 ? segments.length : at, 0, {
      start: lineIndex,
      trackId: null,
      skip: false,
      label: headingOf(lines[lineIndex].text),
    });
    onChange(next);
  };

  const mergeIntoPrevious = (index: number) => onChange(segments.filter((_, i) => i !== index));

  return (
    <div className="flex flex-col gap-4">
      {segments.map((segment, index) => {
        const own = segmentLines(texts, segments, index);
        const suggestions = [...tracks]
          .sort((a, b) => lengthMismatch(own, a.durationSec) - lengthMismatch(own, b.durationSec))
          .slice(0, 3);
        const selected = tracks.find((t) => t.id === segment.trackId);
        return (
          <section
            key={segment.start}
            className={`rounded-2xl border bg-white dark:bg-zinc-900 ${
              segment.skip ? "border-dashed border-zinc-300 opacity-60 dark:border-zinc-700" : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <header className="flex flex-col gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-zinc-100 px-1.5 text-xs tabular-nums text-zinc-500 dark:bg-zinc-800">Đoạn {index + 1}</span>
                <input
                  value={segment.label ?? ""}
                  placeholder="Nhãn trong sách, vd. CD1 Track 3"
                  maxLength={100}
                  onChange={(e) => update(index, { label: e.target.value || null })}
                  className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-medium hover:border-zinc-300 focus:border-indigo-400 dark:hover:border-zinc-700"
                />
                <span className="text-xs text-zinc-500">
                  {wordCount(own)} từ · ≈ {formatTime(estimatedSeconds(own))} khi đọc
                </span>
                <label className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={segment.skip} onChange={(e) => update(index, { skip: e.target.checked })} />
                  Bỏ qua
                </label>
                {index > 0 && (
                  <button
                    type="button"
                    title="Gộp đoạn này vào đoạn phía trên"
                    onClick={() => mergeIntoPrevious(index)}
                    className="rounded px-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                  >
                    ×
                  </button>
                )}
              </div>

              {!segment.skip && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <select
                    value={segment.trackId ?? ""}
                    onChange={(e) => update(index, { trackId: e.target.value ? Number(e.target.value) : null })}
                    className={`rounded-lg border bg-transparent px-2 py-1 dark:bg-zinc-900 ${
                      selected ? "border-emerald-500" : "border-zinc-300 dark:border-zinc-700"
                    }`}
                  >
                    <option value="">— Chọn file MP3 —</option>
                    {tracks.map((t) => {
                      const elsewhere = assigned.has(t.id) && assigned.get(t.id) !== index;
                      return (
                        <option key={t.id} value={t.id}>
                          {t.title}
                          {t.durationSec ? ` (${formatTime(t.durationSec)})` : ""}
                          {elsewhere ? " · đã gán" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {selected && withTranscript.has(selected.id) && (
                    <span className="text-xs text-amber-600">bài này đã có lời thoại, sẽ bị thay</span>
                  )}
                  <span className="text-xs text-zinc-500">Gợi ý theo độ dài:</span>
                  {suggestions.map((t) => (
                    <span key={t.id} className="flex items-center overflow-hidden rounded-full border border-zinc-200 text-xs dark:border-zinc-700">
                      <button
                        type="button"
                        title="Nghe thử 10 giây đầu"
                        onClick={() => preview.toggle(t)}
                        className="px-2 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {preview.playingId === t.id ? "■" : "▶"}
                      </button>
                      <button
                        type="button"
                        onClick={() => update(index, { trackId: t.id })}
                        className={`max-w-48 truncate border-l border-zinc-200 px-2 py-0.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 ${
                          assigned.has(t.id) && assigned.get(t.id) !== index ? "text-zinc-400" : ""
                        }`}
                      >
                        {t.title}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </header>

            <ol className="max-h-80 overflow-y-auto py-1 text-sm">
              {own.map((text, k) => {
                const lineIndex = segment.start + k;
                const line = lines[lineIndex];
                return (
                  <li key={lineIndex}>
                    {line.firstOfPage && (
                      <div className="flex items-center gap-2 px-3 pt-2 text-xs text-zinc-400">
                        Trang {line.page}
                        <span className={`rounded px-1 ${line.source === "ocr" ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"}`}>
                          {line.source === "ocr" ? "OCR – nên soát kỹ" : "chữ gốc"}
                        </span>
                        {onReOcr && line.source === "text" && (
                          <button type="button" disabled={reOcrPage !== null} onClick={() => onReOcr(line.page)} className="hover:text-indigo-600 hover:underline disabled:opacity-50">
                            {reOcrPage === line.page ? "đang OCR…" : "đọc lại bằng OCR"}
                          </button>
                        )}
                      </div>
                    )}
                    <div className="group flex items-start gap-2 px-3 py-0.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <span className={`flex-1 ${headingOf(text) ? "font-semibold text-indigo-700 dark:text-indigo-300" : ""}`}>{text}</span>
                      {k > 0 && (
                        <button
                          type="button"
                          onClick={() => splitAt(lineIndex)}
                          className="invisible shrink-0 rounded border border-indigo-300 px-1.5 text-xs text-indigo-600 group-hover:visible dark:border-indigo-700 dark:text-indigo-400"
                        >
                          Bài mới bắt đầu từ đây
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
