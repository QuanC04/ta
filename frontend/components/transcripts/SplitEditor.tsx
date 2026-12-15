"use client";

import { usePreviewAudio } from "@/hooks/usePreviewAudio";
import type { DocumentPage, DocumentSegment, Track } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { estimatedSeconds, headingOf, lengthMismatch, segmentLines, wordCount } from "@/lib/transcript";
import { touchShown, touchTarget } from "../ui/touch-styles";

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
            className={`rounded-card border bg-surface ${
              segment.skip ? "border-dashed border-line-strong/60 opacity-60" : "border-line"
            }`}
          >
            <header className="flex flex-col gap-2 border-b border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-sunken px-1.5 text-xs tabular-nums text-ink-muted">Đoạn {index + 1}</span>
                <input
                  value={segment.label ?? ""}
                  placeholder="Nhãn trong sách, vd. CD1 Track 3"
                  maxLength={100}
                  onChange={(e) => update(index, { label: e.target.value || null })}
                  className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-medium hover:border-line-strong/60 focus:border-accent"
                />
                <span className="text-xs text-ink-muted">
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
                    className={`rounded px-1.5 text-ink-faint hover:bg-sunken hover:text-ink ${touchTarget}`}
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
                    className={`rounded-lg border bg-transparent px-2 py-1 ${
                      selected ? "border-success" : "border-line-strong/60"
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
                    <span className="text-xs text-honey-strong">bài này đã có lời thoại, sẽ bị thay</span>
                  )}
                  <span className="text-xs text-ink-muted">Gợi ý theo độ dài:</span>
                  {suggestions.map((t) => (
                    <span key={t.id} className="flex items-center overflow-hidden rounded-full border border-line text-xs">
                      <button
                        type="button"
                        title="Nghe thử 10 giây đầu"
                        onClick={() => preview.toggle(t)}
                        className="px-2 py-0.5 hover:bg-sunken"
                      >
                        {preview.playingId === t.id ? "■" : "▶"}
                      </button>
                      <button
                        type="button"
                        onClick={() => update(index, { trackId: t.id })}
                        className={`max-w-48 truncate border-l border-line px-2 py-0.5 hover:bg-sunken ${
                          assigned.has(t.id) && assigned.get(t.id) !== index ? "text-ink-faint" : ""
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
                      <div className="flex items-center gap-2 px-3 pt-2 text-xs text-ink-faint">
                        Trang {line.page}
                        <span className={`rounded px-1 ${line.source === "ocr" ? "bg-honey-soft text-honey-ink" : "bg-success-soft text-success-ink"}`}>
                          {line.source === "ocr" ? "OCR – nên soát kỹ" : "chữ gốc"}
                        </span>
                        {onReOcr && line.source === "text" && (
                          <button type="button" disabled={reOcrPage !== null} onClick={() => onReOcr(line.page)} className="hover:text-ink hover:underline disabled:opacity-50">
                            {reOcrPage === line.page ? "đang OCR…" : "đọc lại bằng OCR"}
                          </button>
                        )}
                      </div>
                    )}
                    <div className="group flex items-start gap-2 px-3 py-0.5 hover:bg-sunken">
                      <span className={`flex-1 ${headingOf(text) ? "font-semibold text-accent-strong" : ""}`}>{text}</span>
                      {k > 0 && (
                        <button
                          type="button"
                          onClick={() => splitAt(lineIndex)}
                          className={`invisible shrink-0 rounded border border-accent px-1.5 text-xs text-accent-strong group-hover:visible ${touchShown} ${touchTarget}`}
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
