"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AudioPlayer } from "@/hooks/useAudioPlayer";
import { useDictationResults } from "@/hooks/useDictationResults";
import type { WaveformState } from "@/hooks/useWaveform";
import type { TranscriptLine, WordTimes } from "@/lib/api";
import { compareDictation, editDictation, expectedWords, isPerfect, ownWordCount } from "@/lib/dictation";
import { nameToken, transcriptNames } from "@/lib/dictation-names";
import { DICTATION_AUTO_NEXT_MS, DICTATION_SHORTCUTS } from "@/lib/shortcuts";
import { dictationGroups, dictationLines, timedDictationParts } from "@/lib/transcript";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";
import { Kbd } from "../ui/Kbd";
import { Notice } from "../ui/Notice";
import { DictationProgressBar } from "./dictation/DictationProgressBar";
import { MaskedLine } from "./dictation/MaskedLine";
import { LineTranslation } from "./LineTranslation";

interface DictationPanelProps extends Pick<AudioPlayer["actions"], "selectDictation" | "replayDictation"> {
  trackId: number;
  lines: TranscriptLine[];
  wordTimes: WordTimes | null;
  waveform: WaveformState;
  buffer: AudioBuffer | null;
  startIndex: number;
}

const NO_WORDS: ReadonlySet<number> = new Set();

function clearTimer(timer: { current: number | null }) {
  if (timer.current !== null) window.clearTimeout(timer.current);
  timer.current = null;
}

/** Keep the answer private until a check or an explicit hint. Only unassisted words earn credit. */
export function DictationPanel({ trackId, lines, wordTimes, waveform, buffer, startIndex, selectDictation, replayDictation }: DictationPanelProps) {
  const [part, setPart] = useState(0);
  // Late waveform downloads must not restart playback or move a cut during practice.
  const [wave] = useState(() => waveform.status === "ready" ? waveform : null);
  const times = wordTimes?.lines.length === lines.length ? wordTimes : null;
  const clips = useMemo(() => dictationLines(lines, times, wave), [lines, times, wave]);
  const groups = useMemo(() => dictationGroups(clips, times, wave), [clips, times, wave]);
  const [index, setIndex] = useState(() => groups.find((g) => g.last >= startIndex)?.first ?? 0);
  const partCounts = useRef(new Map<number, number>());
  /** The lines to go through when practising the weak ones again; null: the whole transcript. */
  const [practice, setPractice] = useState<number[] | null>(null);
  const groupIndex = groups.findIndex((g) => g.last >= index);
  const group = practice ? null : groups[groupIndex];
  const lastIndex = group?.last ?? index;
  const joined = lastIndex > index;
  const parts = useMemo(() => group && group.last > group.first ? [group.clip] :
    timedDictationParts(clips[index], times?.lines[index], wave), [group, clips, times, wave, index]);
  const { results, record } = useDictationResults(trackId);
  /** The words typed right when the answer was first shown (null: not shown before solving). */
  const beforeAnswer = useRef<ReadonlySet<number> | null>(null);
  /** This visit to the line is saved already. */
  const saved = useRef(false);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [hinted, setHinted] = useState<ReadonlySet<number>>(NO_WORDS);
  const [autoNext, setAutoNext] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [scores, setScores] = useState<Map<number, number>>(new Map());
  const box = useRef<HTMLTextAreaElement>(null);
  const nextTimer = useRef<number | null>(null);
  const resultBox = useRef<HTMLDivElement>(null);
  const line = parts[part];
  const start = line?.startSec;
  const end = line?.endSec;
  const playable = start != null && end != null;
  const step = practice ? practice.indexOf(index) : groupIndex;
  const stepCount = practice ? practice.length : groups.length;
  const lineAt = (s: number) => (practice ? practice[s] : groups[s]?.first);
  const lastPart = part === parts.length - 1;
  const isLast = lastPart && step >= stepCount - 1;
  const lastTry = results?.results.find((r) => r.position === index);
  const weak = useMemo(() => results?.weak.filter((p) => p < lines.length) ?? [], [results, lines.length]);

  const words = useMemo(() => (line ? expectedWords(line.text) : []), [line]);
  const names = useMemo(() => transcriptNames(lines), [lines]);
  const visibleHints = useMemo(() => {
    const visible = new Set(hinted);
    words.forEach((word, i) => {
      const name = nameToken(word);
      if (names.has(name) || names.has(name.toLowerCase())) visible.add(i);
    });
    return visible;
  }, [words, names, hinted]);
  const comparison = useMemo(() => compareDictation(line?.text ?? "", typed), [line, typed]);
  const correct = useMemo(
    () => new Set(comparison.words.flatMap((w) => (w.kind === "ok" ? [w.index] : []))),
    [comparison],
  );
  const solved = checked && isPerfect(comparison);

  const cancelAdvance = useCallback(() => {
    clearTimer(nextTimer);
    setAdvancing(false);
  }, []);

  const play = () => {
    replayDictation();
    box.current?.focus();
  };

  // Use the selected part, not the transcript line under the playhead at its end.
  useEffect(() => {
    box.current?.focus();
    return selectDictation(playable ? { start, end, buffer, onManualPlayback: cancelAdvance } : null);
  }, [index, part, start, end, playable, buffer, selectDictation, cancelAdvance]);

  // No pending move to the next line once the panel is gone.
  useEffect(() => () => clearTimer(nextTimer), []);

  // After a check, scroll the result into view: on a phone the keyboard can hide it.
  useEffect(() => {
    if (checked || revealed || hinted.size) resultBox.current?.scrollIntoView({ block: "nearest" });
  }, [checked, revealed, hinted]);

  /** The API tracks original lines. Weight parts by word count, including skipped parts. */
  const save = (finishLine: boolean) => {
    if (saved.current) return;
    if (joined) {
      if (!finishLine || (!typed.trim() && !beforeAnswer.current)) return;
      saved.current = true;
      let offset = 0;
      const updated = new Map(scores);
      const attempted = comparison.words.reduce((end, word) =>
        word.kind === "ok" || word.kind === "wrong" ? word.index + 1 : end, 0);
      for (let position = index; position <= lastIndex; position++) {
        if (!beforeAnswer.current && offset >= attempted) break;
        const size = expectedWords(lines[position].text).length;
        if (!size) continue;
        const earned = ownWordCount(correct, hinted, beforeAnswer.current, offset, offset + size);
        const score = Math.round(100 * earned / size);
        updated.set(position, score);
        record(position, score);
        offset += size;
      }
      setScores(updated);
      return;
    }
    const counts = partCounts.current;
    if (typed.trim() || beforeAnswer.current) counts.set(part, ownWordCount(correct, hinted, beforeAnswer.current));
    if (!finishLine || counts.size === 0) return;
    saved.current = true;
    const total = expectedWords(lines[index].text).length;
    const earned = [...counts.values()].reduce((a, b) => a + b, 0);
    const score = total ? Math.round((earned / total) * 100) : 0;
    setScores((s) => new Map(s).set(index, score));
    record(index, score);
  };

  const go = (next: number | undefined, nextPart = 0, restart = false) => {
    if (next === undefined || next < 0 || next >= lines.length) return;
    const leaving = next !== index || restart;
    save(leaving);
    if (leaving) {
      partCounts.current.clear();
      saved.current = false;
    }
    beforeAnswer.current = null;
    cancelAdvance();
    if (next === index && nextPart === part) play();
    setIndex(next);
    setPart(nextPart);
    setTyped("");
    setChecked(false);
    setRevealed(false);
    setHinted(NO_WORDS);
  };

  const type = (value: string) => {
    cancelAdvance();
    setTyped(value);
    setChecked(false);
  };

  const forward = () => lastPart ? go(lineAt(step + 1)) : go(index, part + 1);
  const back = () => part === 0 ? go(lineAt(step - 1)) : go(index, part - 1);

  const check = () => {
    setChecked(true);
    box.current?.focus();
    if (!isPerfect(comparison) || solved) return;
    save(lastPart);
    if (autoNext && !isLast) {
      setAdvancing(true);
      nextTimer.current = window.setTimeout(forward, DICTATION_AUTO_NEXT_MS);
    }
  };

  /** Opens the first word that is neither typed right nor hinted yet. */
  const hint = () => {
    const next = words.findIndex((_, i) => !correct.has(i) && !visibleHints.has(i));
    if (next >= 0) setHinted((h) => new Set(h).add(next));
  };

  const fill = (at: number) => {
    const edit = editDictation(typed, comparison, at);
    if (!edit) return;
    const { hint, text, caret } = edit;
    if (hint !== null) setHinted((h) => new Set(h).add(hint));
    cancelAdvance();
    setTyped(text);
    if (isPerfect(compareDictation(line.text, text))) setChecked(false);
    box.current?.focus();
    requestAnimationFrame(() => {
      if (box.current?.value === text) box.current.setSelectionRange(caret, caret);
    });
  };

  const average = scores.size ? Math.round([...scores.values()].reduce((a, b) => a + b, 0) / scores.size) : null;

  const startPractice = () => {
    if (weak.length === 0) return;
    setPractice(weak);
    go(weak[0], 0, true);
  };

  const stopPractice = () => {
    cancelAdvance();
    const target = groups[groupIndex];
    if (target.last > target.first) go(target.first, 0, true);
    setPractice(null);
  };

  if (!line) return <p className="text-sm text-ink-muted">Chưa có câu nào.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button size="sm" onClick={back} disabled={step <= 0 && part === 0}>
          ← {part === 0 ? "Câu trước" : "Đoạn trước"}
        </Button>
        <span className="tabular-nums">
          {practice ? `Câu ${step + 1}/${stepCount}` : `Câu ${index + 1}${joined ? `–${lastIndex + 1}` : ""}/${lines.length}`}
          {parts.length > 1 && ` · đoạn ${part + 1}/${parts.length}`}
          {practice && <span className="ml-1 text-ink-muted">(câu {index + 1} của bài)</span>}
          {line.speaker && <span className="ml-1 text-ink-muted">· {line.speaker}</span>}
        </span>
        <Button size="sm" onClick={forward} disabled={isLast}>
          {lastPart ? "Câu sau" : "Đoạn sau"} →
        </Button>
        <Button size="sm" variant="primary" onClick={play} disabled={!playable}>
          ▶ {parts.length > 1 ? "Nghe đoạn" : "Nghe câu"}
        </Button>
        {average !== null && (
          <span className="ml-auto text-ink-muted">
            Trung bình {average}% · {scores.size} câu
          </span>
        )}
      </div>
      <DictationProgressBar
        done={results?.done ?? null}
        lines={lines.length}
        weak={weak.length}
        lastScore={joined ? null : lastTry?.lastScore ?? null}
        practising={practice !== null}
        onPractice={startPractice}
        onStop={stopPractice}
      />
      {!playable && <Notice tone="honey">Câu này chưa được khớp thời gian nên chưa nghe riêng được.</Notice>}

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
          else if (solved) forward();
          else check();
        }}
        placeholder="Gõ lại câu vừa nghe… (Enter: kiểm tra · Ctrl hoặc Shift+Enter: nghe lại từ đầu · Tab: gợi ý 1 từ)"
        aria-label="Gõ lại câu vừa nghe"
        // A phone keyboard must not fix spelling or suggest words: that would type the answer.
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        className={`${fieldClass} p-3 text-base leading-relaxed`}
      />

      {(checked || revealed || visibleHints.size > 0) && (
        <div ref={resultBox} role="status" className="flex flex-col gap-2">
          {solved ? (
            <Notice tone="success" className="animate-fade-in">
              <b>Chính xác!</b>
              {hinted.size > 0 && ` (dùng ${hinted.size} gợi ý)`}{" "}
              {isLast
                ? `${practice ? "Xong các câu hay sai" : "Xong bài"} · trung bình ${average ?? 100}% trên ${scores.size} câu.`
                : advancing
                  ? "Đang chuyển tiếp…"
                  : "Enter để đi tiếp."}
            </Notice>
          ) : checked && (
            <p className="text-sm text-ink-muted">
              <b className="text-honey-strong">Chưa đúng</b> · đúng {comparison.correct}/{comparison.total} từ
            </p>
          )}
          <MaskedLine comparison={comparison} checked={checked} hinted={visibleHints} showAll={revealed} onEdit={fill} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button variant="success" onClick={check} disabled={solved}>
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
        <Button
          variant="ghost"
          onClick={() => {
            // Words typed after the answer is on screen are not the learner's own.
            if (!revealed && !solved && !beforeAnswer.current) beforeAnswer.current = new Set(correct);
            setRevealed((v) => !v);
          }}
        >
          {revealed ? "Ẩn đáp án" : "Hiện đáp án"}
        </Button>
        <LineTranslation
          key={`${index}-${part}-${practice !== null}`}
          text={line.text}
          dictation={solved ? "solved" : "typing"}
        />
        <label className="ml-auto flex items-center gap-1.5 text-ink-muted">
          <input
            type="checkbox"
            checked={autoNext}
            onChange={(e) => {
              setAutoNext(e.target.checked);
              if (!e.target.checked) cancelAdvance();
            }}
          />
          Tự sang câu khi đúng hết
        </label>
      </div>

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
