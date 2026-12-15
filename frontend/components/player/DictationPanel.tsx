"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TranscriptLine } from "@/lib/api";
import { compareDictation, type DictationResult, expectedWords, firstMistake, isPerfect } from "@/lib/dictation";
import { DICTATION_AUTO_NEXT_MS, DICTATION_SHORTCUTS, SEEK_SMALL_SEC } from "@/lib/shortcuts";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";
import { Kbd } from "../ui/Kbd";
import { Notice } from "../ui/Notice";
import { CheckResult } from "./dictation/CheckResult";
import { MaskedLine } from "./dictation/MaskedLine";

interface DictationPanelProps {
  lines: TranscriptLine[];
  startIndex: number;
  playRange: (start: number, end: number) => void;
}

const NO_WORDS: ReadonlySet<number> = new Set();

function clearTimer(timer: { current: number | null }) {
  if (timer.current !== null) window.clearTimeout(timer.current);
  timer.current = null;
}

/**
 * Dictation, like dailydictation.com: hear one line, type it; the line is shown as
 * "*** ****" and every word typed right appears at once. Tab opens the next hidden word,
 * Enter checks up to the first mistake and opens that word (then moves on), Shift+Enter
 * replays; Ctrl still rewinds.
 * A line typed without a mistake moves on to the next by itself.
 */
export function DictationPanel({ lines, startIndex, playRange }: DictationPanelProps) {
  const [index, setIndex] = useState(startIndex);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<DictationResult | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hinted, setHinted] = useState<ReadonlySet<number>>(NO_WORDS);
  const [autoNext, setAutoNext] = useState(true);
  const [scores, setScores] = useState<Map<number, number>>(new Map());
  const box = useRef<HTMLTextAreaElement>(null);
  const nextTimer = useRef<number | null>(null);
  const resultBox = useRef<HTMLDivElement>(null);
  const line = lines[index];
  const playable = line?.startSec != null && line.endSec != null;
  const isLast = index >= lines.length - 1;

  const words = useMemo(() => (line ? expectedWords(line.text) : []), [line]);
  // Compared on every keystroke (a few dozen words), so right words show while typing.
  const live = useMemo(() => (line && typed.trim() ? compareDictation(line.text, typed) : null), [line, typed]);
  const correct = useMemo(
    () => new Set(live?.words.flatMap((w) => (w.kind === "ok" ? [w.index] : [])) ?? []),
    [live],
  );
  const solved = live !== null && isPerfect(live);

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

  // No pending move to the next line once the panel is gone.
  useEffect(() => () => clearTimer(nextTimer), []);

  // After a check, scroll the result into view: on a phone the keyboard can hide it.
  useEffect(() => {
    if (result) resultBox.current?.scrollIntoView({ block: "nearest" });
  }, [result]);

  const go = (next: number) => {
    if (next < 0 || next >= lines.length) return;
    clearTimer(nextTimer);
    setIndex(next);
    setTyped("");
    setResult(null);
    setRevealed(false);
    setHinted(NO_WORDS);
  };

  const type = (value: string) => {
    clearTimer(nextTimer);
    setTyped(value);
    setResult(null);
    if (!line) return;
    const r = compareDictation(line.text, value);
    if (!isPerfect(r)) return;
    setScores((s) => new Map(s).set(index, r.score));
    if (autoNext && !isLast) nextTimer.current = window.setTimeout(() => go(index + 1), DICTATION_AUTO_NEXT_MS);
  };

  /** Checks up to the first mistake and opens the right word there, as a hint. */
  const check = () => {
    if (!line || !typed.trim()) return;
    const r = compareDictation(line.text, typed);
    setResult(r);
    setScores((s) => new Map(s).set(index, r.score));
    const mistake = r.words[firstMistake(r)];
    if (mistake && mistake.kind !== "extra" && !hinted.has(mistake.index)) {
      setHinted((h) => new Set(h).add(mistake.index));
    }
  };

  /** Opens the first word that is neither typed right nor hinted yet. */
  const hint = () => {
    const next = words.findIndex((_, i) => !correct.has(i) && !hinted.has(i));
    if (next >= 0) setHinted((h) => new Set(h).add(next));
  };

  const average = scores.size ? Math.round([...scores.values()].reduce((a, b) => a + b, 0) / scores.size) : null;

  if (!line) return <p className="text-sm text-ink-muted">Chưa có câu nào.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button size="sm" onClick={() => go(index - 1)} disabled={index === 0}>
          ← Câu trước
        </Button>
        <span className="tabular-nums">
          Câu {index + 1}/{lines.length}
          {line.speaker && <span className="ml-1 text-ink-muted">· {line.speaker}</span>}
        </span>
        <Button size="sm" onClick={() => go(index + 1)} disabled={isLast} title="Bỏ qua câu này">
          Câu sau →
        </Button>
        <Button size="sm" variant="primary" onClick={play} disabled={!playable}>
          ▶ Nghe câu
        </Button>
        {average !== null && (
          <span className="ml-auto text-ink-muted">
            Trung bình {average}% · {scores.size} câu
          </span>
        )}
      </div>
      {!playable && <Notice tone="honey">Câu này chưa được khớp thời gian nên chưa nghe riêng được.</Notice>}

      <MaskedLine words={words} correct={correct} hinted={hinted} showAll={revealed} />

      <textarea
        ref={box}
        value={typed}
        rows={3}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
            e.preventDefault();
            hint();
            return;
          }
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (e.shiftKey) play();
          else if (result || solved) go(index + 1);
          else check();
        }}
        placeholder={`Gõ lại câu vừa nghe… (Enter: kiểm tra · Shift+Enter: nghe lại · Tab: gợi ý 1 từ · Ctrl: lùi ${SEEK_SMALL_SEC}s)`}
        aria-label="Gõ lại câu vừa nghe"
        // A phone keyboard must not fix spelling or suggest words: that would type the answer.
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        className={`${fieldClass} p-3 text-base leading-relaxed`}
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button variant="success" onClick={check} disabled={!typed.trim()}>
          Kiểm tra (Enter)
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            hint();
            box.current?.focus();
          }}
        >
          Gợi ý 1 từ (Tab)
        </Button>
        <Button variant="ghost" onClick={() => setRevealed((v) => !v)}>
          {revealed ? "Ẩn đáp án" : "Hiện đáp án"}
        </Button>
        <label className="ml-auto flex items-center gap-1.5 text-ink-muted">
          <input
            type="checkbox"
            checked={autoNext}
            onChange={(e) => {
              setAutoNext(e.target.checked);
              if (!e.target.checked) clearTimer(nextTimer);
            }}
          />
          Tự sang câu khi đúng hết
        </label>
      </div>

      {solved && (
        <Notice tone="success" className="animate-fade-in">
          <b>Chính xác!</b>
          {hinted.size > 0 && ` (dùng ${hinted.size} gợi ý)`}{" "}
          {isLast
            ? `Xong bài · trung bình ${average ?? 100}% trên ${scores.size} câu.`
            : autoNext
              ? "Đang sang câu sau…"
              : "Enter để sang câu sau."}
        </Notice>
      )}

      {result && !solved && (
        <div ref={resultBox}>
          <CheckResult result={result} hints={hinted.size} />
        </div>
      )}

      <details className="text-xs text-ink-muted">
        <summary className="cursor-pointer font-semibold hover:text-ink">Phím tắt khi gõ</summary>
        <ul className="mt-2 flex flex-col gap-1.5">
          {DICTATION_SHORTCUTS.map((s) => (
            <li key={s.keys}>
              <Kbd>{s.keys}</Kbd> {s.action}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
