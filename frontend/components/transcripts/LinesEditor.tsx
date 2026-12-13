"use client";

import type { TranscriptLine } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";
import { splitSentences } from "@/lib/transcript";

interface LinesEditorProps {
  lines: TranscriptLine[];
  onChange: (lines: TranscriptLine[]) => void;
}

const blank = (): TranscriptLine => ({ speaker: null, text: "", startSec: null, endSec: null });

/** One row per speaker turn: fix OCR mistakes, merge wrapped lines, split long turns. */
export function LinesEditor({ lines, onChange }: LinesEditorProps) {
  const set = (i: number, change: Partial<TranscriptLine>) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, ...change } : l)));

  const mergeUp = (i: number) => {
    const prev = lines[i - 1];
    const merged = { ...prev, text: `${prev.text} ${lines[i].text}`.trim(), endSec: lines[i].endSec ?? prev.endSec };
    onChange([...lines.slice(0, i - 1), merged, ...lines.slice(i + 1)]);
  };

  const splitIntoSentences = (i: number) => {
    const parts = splitSentences(lines[i].text);
    if (parts.length < 2) return;
    const pieces = parts.map((text, k) => ({
      speaker: lines[i].speaker,
      text,
      // Only the first piece keeps the turn's start; the others are synced afterwards.
      startSec: k === 0 ? lines[i].startSec : null,
      endSec: null,
    }));
    onChange([...lines.slice(0, i), ...pieces, ...lines.slice(i + 1)]);
  };

  const insertAfter = (i: number) => onChange([...lines.slice(0, i + 1), blank(), ...lines.slice(i + 1)]);
  const remove = (i: number) => onChange(lines.filter((_, k) => k !== i));

  if (lines.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
        Chưa có dòng nào. Nhập từ PDF ở trang thư mục, tải lên file .srt / .vtt / .txt, hoặc dán chữ vào.
        <button type="button" onClick={() => onChange([blank()])} className="ml-2 text-indigo-600 hover:underline">
          Thêm dòng trống
        </button>
      </div>
    );
  }

  return (
    <ol className="flex flex-col divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {lines.map((line, i) => (
        <li key={i} className="group flex items-start gap-2 px-3 py-2">
          <span className="w-6 pt-1.5 text-right text-xs tabular-nums text-zinc-400">{i + 1}</span>
          <input
            value={line.speaker ?? ""}
            onChange={(e) => set(i, { speaker: e.target.value || null })}
            placeholder="Người nói"
            maxLength={50}
            aria-label={`Người nói dòng ${i + 1}`}
            className="w-24 shrink-0 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold hover:border-zinc-300 focus:border-indigo-400 dark:hover:border-zinc-700"
          />
          <textarea
            value={line.text}
            onChange={(e) => set(i, { text: e.target.value })}
            rows={Math.max(1, Math.ceil(line.text.length / 70))}
            aria-label={`Nội dung dòng ${i + 1}`}
            className={`min-w-0 flex-1 resize-y rounded-lg border bg-transparent px-2 py-1 text-sm leading-relaxed focus:border-indigo-400 ${
              line.text.trim() ? "border-transparent hover:border-zinc-300 dark:hover:border-zinc-700" : "border-red-300"
            }`}
          />
          <span className="w-16 shrink-0 pt-1.5 text-right font-mono text-xs text-zinc-400">
            {line.startSec !== null ? formatPreciseTime(line.startSec) : "—"}
          </span>
          <span className="flex shrink-0 gap-0.5 pt-0.5 text-xs opacity-40 group-focus-within:opacity-100 group-hover:opacity-100">
            {i > 0 && <RowButton title="Gộp vào dòng trên" onClick={() => mergeUp(i)}>↑ gộp</RowButton>}
            <RowButton title="Tách thành từng câu" onClick={() => splitIntoSentences(i)}>tách câu</RowButton>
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
      className={`rounded px-1.5 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${danger ? "hover:text-red-600" : ""}`}
    >
      {children}
    </button>
  );
}
