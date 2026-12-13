"use client";

import { useState } from "react";
import type { TranscriptLine } from "@/lib/api";
import { cx } from "@/lib/cx";
import { autoSegments, headingOf, linesToTranscript, segmentLines } from "@/lib/transcript";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { type PdfReadResult, PdfReader } from "./PdfReader";

export interface PdfImport {
  lines: TranscriptLine[];
  /** File name (and part) for messages. */
  source: string;
  /** The part's heading, e.g. "CD1 Track 3". */
  label: string | null;
}

interface Part {
  label: string | null;
  lines: string[];
}

interface TrackPdfImportProps {
  /** The track's label in the book: the part with this heading is picked first. */
  preferredLabel: string;
  onImport: (result: PdfImport) => void;
  onCancel: () => void;
}

/** One track's transcript from a PDF: read the pages, then pick the part when the PDF has several. */
export function TrackPdfImport({ preferredLabel, onImport, onCancel }: TrackPdfImportProps) {
  const [read, setRead] = useState<{ fileName: string; parts: Part[] } | null>(null);
  const [choice, setChoice] = useState(0);

  const take = (fileName: string, part: Part) =>
    onImport({
      lines: linesToTranscript(part.lines),
      source: part.label ? `${fileName} · ${part.label}` : fileName,
      label: part.label,
    });

  const onRead = ({ fileName, pages, doc }: PdfReadResult) => {
    void doc.loadingTask.destroy(); // only the text is needed from here on
    const all = pages.flatMap((p) => p.lines);
    const segments = autoSegments(all);
    // Text before the first heading (answer keys, instructions) is left out.
    const parts = segments
      .map((segment, i) => ({ segment, lines: segmentLines(all, segments, i) }))
      .filter(({ segment }) => !segment.skip)
      .map(({ segment, lines }) => ({ label: segment.label, lines }));
    if (parts.length <= 1) return take(fileName, parts[0] ?? { label: null, lines: all });
    const wanted = preferredLabel.trim().toLowerCase();
    const match = parts.findIndex((p) => p.label?.toLowerCase() === wanted);
    setChoice(Math.max(0, match));
    setRead({ fileName, parts });
  };

  if (!read) {
    return (
      <div className="flex flex-col gap-2">
        <PdfReader onRead={onRead} />
        <Button variant="ghost" size="sm" onClick={onCancel} className="self-start">
          Đóng
        </Button>
      </div>
    );
  }

  return (
    <Card as="div" className="flex flex-col gap-3">
      <h2 className="font-semibold">Chọn đoạn của bài này</h2>
      <p className="text-sm text-ink-muted">
        {read.fileName} có {read.parts.length} đoạn theo tiêu đề. Chọn đoạn ứng với bài đang mở.
      </p>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="sr-only">Đoạn trong PDF</legend>
        {read.parts.map((part, i) => (
          <label
            key={i}
            className={cx(
              "flex cursor-pointer items-start gap-2 rounded-control border px-3 py-2",
              choice === i ? "border-accent bg-accent-soft" : "border-line hover:bg-sunken",
            )}
          >
            <input type="radio" name="pdf-part" checked={choice === i} onChange={() => setChoice(i)} className="mt-1.5" />
            <span className="min-w-0">
              <b>{part.label ?? "Không có tiêu đề"}</b>{" "}
              <span className="text-xs text-ink-muted">· {part.lines.filter((l) => !headingOf(l)).length} dòng</span>
              <span className="block truncate text-sm text-ink-muted">{part.lines.find((l) => !headingOf(l))}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => take(read.fileName, read.parts[choice])}>
          Dùng đoạn này
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </Card>
  );
}
