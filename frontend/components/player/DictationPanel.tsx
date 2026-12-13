"use client";

import { useEffect, useRef, useState } from "react";
import type { TranscriptLine } from "@/lib/api";
import { compareDictation, type DictationResult } from "@/lib/dictation";
import { SEEK_SMALL_SEC } from "@/lib/shortcuts";

interface DictationPanelProps {
  lines: TranscriptLine[];
  startIndex: number;
  playRange: (start: number, end: number) => void;
}

/**
 * Dictation: hear one line, type it, check it word by word. In the box, Enter checks (then
 * moves on) and Shift+Enter replays the line; Ctrl still rewinds 2 seconds.
 */
export function DictationPanel({ lines, startIndex, playRange }: DictationPanelProps) {
  const [index, setIndex] = useState(startIndex);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<DictationResult | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [scores, setScores] = useState<Map<number, number>>(new Map());
  const box = useRef<HTMLTextAreaElement>(null);
  const line = lines[index];
  const playable = line?.startSec != null && line.endSec != null;

  const play = () => {
    if (line?.startSec != null && line.endSec != null) playRange(line.startSec, line.endSec);
    box.current?.focus();
  };

  // Moving to a line plays it once (the parent remounts this panel per track).
  useEffect(() => {
    const l = lines[index];
    if (l?.startSec != null && l.endSec != null) playRange(l.startSec, l.endSec);
    box.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the line changes
  }, [index]);

  const go = (next: number) => {
    if (next < 0 || next >= lines.length) return;
    setIndex(next);
    setTyped("");
    setResult(null);
    setRevealed(false);
  };

  const check = () => {
    if (!line || !typed.trim()) return;
    const r = compareDictation(line.text, typed);
    setResult(r);
    setScores((s) => new Map(s).set(index, r.score));
  };

  const average = scores.size ? Math.round([...scores.values()].reduce((a, b) => a + b, 0) / scores.size) : null;

  if (!line) return <p className="text-sm text-zinc-500">Chưa có câu nào.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className="rounded-lg border border-zinc-300 px-2 py-1 disabled:opacity-40 dark:border-zinc-700">
          ← Câu trước
        </button>
        <span className="tabular-nums">
          Câu {index + 1}/{lines.length}
          {line.speaker && <span className="ml-1 text-zinc-500">· {line.speaker}</span>}
        </span>
        <button type="button" onClick={() => go(index + 1)} disabled={index >= lines.length - 1} className="rounded-lg border border-zinc-300 px-2 py-1 disabled:opacity-40 dark:border-zinc-700">
          Câu sau →
        </button>
        <button type="button" onClick={play} disabled={!playable} className="rounded-lg bg-indigo-600 px-3 py-1 text-white disabled:opacity-40">
          ▶ Nghe câu
        </button>
        {average !== null && (
          <span className="ml-auto text-zinc-500">
            Trung bình {average}% · {scores.size} câu
          </span>
        )}
      </div>
      {!playable && <p className="text-sm text-amber-600">Câu này chưa được khớp thời gian nên chưa nghe riêng được.</p>}

      <textarea
        ref={box}
        value={typed}
        rows={3}
        onChange={(e) => {
          setTyped(e.target.value);
          setResult(null);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (e.shiftKey) play();
          else if (result) go(index + 1);
          else check();
        }}
        placeholder={`Gõ lại câu vừa nghe… (Enter: kiểm tra · Shift+Enter: nghe lại · Ctrl: lùi ${SEEK_SMALL_SEC}s)`}
        className="rounded-xl border border-zinc-300 bg-transparent p-3 text-base leading-relaxed dark:border-zinc-700"
      />

      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={check} disabled={!typed.trim()} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white disabled:opacity-40">
          Kiểm tra (Enter)
        </button>
        <button type="button" onClick={() => setRevealed((v) => !v)} className="rounded-lg border border-zinc-300 px-3 py-1.5 dark:border-zinc-700">
          {revealed ? "Ẩn đáp án" : "Hiện đáp án"}
        </button>
      </div>

      {result && (
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="mb-2 text-sm">
            <b className={result.score >= 90 ? "text-emerald-600" : result.score >= 60 ? "text-amber-600" : "text-red-600"}>{result.score}%</b>{" "}
            · đúng {result.correct}/{result.total} từ · Enter để sang câu sau
          </p>
          <p className="leading-loose">
            {result.words.map((w, k) => {
              if (w.kind === "ok") return <span key={k} className="mr-1 text-emerald-700 dark:text-emerald-400">{w.word}</span>;
              if (w.kind === "missing")
                return (
                  <span key={k} title="Thiếu từ này" className="mr-1 rounded bg-zinc-200 px-1 text-zinc-600 underline decoration-dotted dark:bg-zinc-700 dark:text-zinc-300">
                    {w.word}
                  </span>
                );
              if (w.kind === "extra")
                return (
                  <span key={k} title="Từ thừa" className="mr-1 text-red-500 line-through">
                    {w.typed}
                  </span>
                );
              return (
                <span key={k} className="mr-1">
                  <span className="text-red-500 line-through">{w.typed}</span>{" "}
                  <span className="rounded bg-amber-100 px-1 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">{w.word}</span>
                </span>
              );
            })}
          </p>
        </div>
      )}

      {revealed && (
        <p className="rounded-xl bg-zinc-100 p-3 leading-relaxed dark:bg-zinc-800">
          {line.speaker && <b className="mr-1">{line.speaker}:</b>}
          {line.text}
        </p>
      )}
    </div>
  );
}
