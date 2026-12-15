"use client";

import type { TranscriptLine } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";
import { splitLineForDictation } from "@/lib/transcript";
import { Button } from "../ui/Button";
import { linkClass } from "../ui/link-styles";
import { touchShown, touchTarget } from "../ui/touch-styles";

interface LinesEditorProps {
  lines: TranscriptLine[];
  onChange: (lines: TranscriptLine[]) => void;
  /** Lets Whisper write the transcript (offered when there is none); absent while it listens. */
  onTranscribe?: () => void;
}

const blank = (): TranscriptLine => ({ speaker: null, text: "", startSec: null, endSec: null });

/** One row per speaker turn: fix OCR mistakes, merge wrapped lines, split long turns. */
export function LinesEditor({ lines, onChange, onTranscribe }: LinesEditorProps) {
  const set = (i: number, change: Partial<TranscriptLine>) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, ...change } : l)));

  const mergeUp = (i: number) => {
    const prev = lines[i - 1];
    const merged = { ...prev, text: `${prev.text} ${lines[i].text}`.trim(), endSec: lines[i].endSec ?? prev.endSec };
    onChange([...lines.slice(0, i - 1), merged, ...lines.slice(i + 1)]);
  };

  const splitIntoSentences = (i: number) => {
    // Only the first piece keeps the line's start; the others are synced afterwards.
    const pieces = splitLineForDictation(lines[i]);
    if (pieces.length < 2) return;
    onChange([...lines.slice(0, i), ...pieces, ...lines.slice(i + 1)]);
  };

  const insertAfter = (i: number) => onChange([...lines.slice(0, i + 1), blank(), ...lines.slice(i + 1)]);
  const remove = (i: number) => onChange(lines.filter((_, k) => k !== i));

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-control border border-dashed border-line-strong/60 p-6 text-center text-sm text-ink-muted">
        <p>
          Chưa có dòng nào. Bấm &quot;Nhập từ PDF&quot;, tải lên file .srt / .vtt / .txt, hoặc dán chữ vào.
          {onTranscribe && " Bài không có lời thoại thì để Whisper nghe và chép lời."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onTranscribe && (
            <Button size="sm" onClick={onTranscribe}>
              Whisper chép lời
            </Button>
          )}
          <button type="button" onClick={() => onChange([blank()])} className={linkClass}>
            Thêm dòng trống
          </button>
        </div>
      </div>
    );
  }

  return (
    <ol className="flex flex-col divide-y divide-line rounded-control border border-line bg-surface">
      {lines.map((line, i) => (
        <li key={i} className="group flex items-start gap-2 px-3 py-2">
          <span className="w-6 pt-1.5 text-right text-xs tabular-nums text-ink-faint">{i + 1}</span>
          <input
            value={line.speaker ?? ""}
            onChange={(e) => set(i, { speaker: e.target.value || null })}
            placeholder="Người nói"
            maxLength={50}
            aria-label={`Người nói dòng ${i + 1}`}
            className="w-24 shrink-0 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold hover:border-line-strong/60 focus:border-accent"
          />
          <textarea
            value={line.text}
            onChange={(e) => set(i, { text: e.target.value })}
            rows={Math.max(1, Math.ceil(line.text.length / 70))}
            aria-label={`Nội dung dòng ${i + 1}`}
            className={`min-w-0 flex-1 resize-y rounded-lg border bg-transparent px-2 py-1 text-sm leading-relaxed focus:border-accent ${
              line.text.trim() ? "border-transparent hover:border-line-strong/60" : "border-danger/60"
            }`}
          />
          <span className="w-16 shrink-0 pt-1.5 text-right font-mono text-xs text-ink-faint">
            {line.startSec !== null ? formatPreciseTime(line.startSec) : "—"}
          </span>
          <span className={`flex shrink-0 gap-0.5 pt-0.5 text-xs opacity-40 group-focus-within:opacity-100 group-hover:opacity-100 ${touchShown}`}>
            {i > 0 && <RowButton title="Gộp vào dòng trên" onClick={() => mergeUp(i)}>↑ gộp</RowButton>}
            <RowButton title="Tách thành câu ngắn để nghe chép" onClick={() => splitIntoSentences(i)}>tách câu</RowButton>
            <RowButton title="Thêm dòng trống bên dưới" onClick={() => insertAfter(i)}>+</RowButton>
            <RowButton title="Xóa dòng" onClick={() => remove(i)} danger>×</RowButton>
          </span>
        </li>
      ))}
    </ol>
  );
}

function RowButton({ children, title, onClick, danger }: { children: React.ReactNode; title: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded px-1.5 py-0.5 hover:bg-sunken ${touchTarget} ${danger ? "hover:text-danger-strong" : ""}`}
    >
      {children}
    </button>
  );
}
