"use client";

import { useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useWhisperJob } from "@/hooks/useWhisperJob";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { applyAlignment, estimatedAlignSeconds, sameTexts } from "@/lib/align";
import { type AlignResult, alignTranscript, type TranscriptLine } from "@/lib/api";
import { formatDuration, formatPreciseTime, formatRate } from "@/lib/format";
import { CTRL_REWIND_SEC, RATE_STEP, SEEK_SMALL_SEC, SYNC_NUDGE_SEC, SYNC_REACTION_SEC, SYNC_SHORTCUTS } from "@/lib/shortcuts";
import { lineAt, withLineEnds } from "@/lib/transcript";
import { touchTarget } from "../ui/touch-styles";
import { AutoAlignBar } from "./AutoAlignBar";

interface SyncPanelProps {
  trackId: number;
  src: string;
  lines: TranscriptLine[];
  onChange: (lines: TranscriptLine[]) => void;
  onDuration?: (seconds: number) => void;
}

const RATES = [0.75, 0.9, 1];

/**
 * Sync: play the track and press Enter when each line starts (the selected line gets the mark,
 * then the cursor moves on), or let Whisper place every mark and check the doubtful lines.
 */
export function SyncPanel({ trackId, src, lines, onChange, onDuration }: SyncPanelProps) {
  const { audioRef, state, actions } = useAudioPlayer({ onDuration });
  const { playing, currentTime, duration, rate } = state;
  const firstUnsynced = lines.findIndex((l) => l.startSec === null);
  const [cursor, setCursor] = useState(firstUnsynced < 0 ? lines.length : firstUnsynced);
  /** Lines Whisper was unsure of (⚠), until their mark is changed by hand. */
  const [doubtful, setDoubtful] = useState<ReadonlySet<number>>(new Set());
  const listRef = useRef<HTMLOListElement>(null);
  const timed = withLineEnds(lines, duration || null);
  const playingLine = lineAt(timed, currentTime);
  const synced = lines.filter((l) => l.startSec !== null).length;

  const applyResult = (texts: string[], result: AlignResult): string => {
    if (!sameTexts(lines, texts)) {
      return "Lời thoại đã đổi trong lúc Whisper nghe: bấm Tự khớp lại (lần này chỉ mất vài giây).";
    }
    if (synced > 0 && !window.confirm(`Thay mốc của ${synced} câu đã khớp bằng kết quả của Whisper?`)) {
      return "Đã giữ nguyên các mốc cũ.";
    }
    const aligned = applyAlignment(lines, result);
    onChange(aligned.lines);
    setDoubtful(new Set(aligned.doubtful));
    if (aligned.doubtful.length > 0) setCursor(aligned.doubtful[0]);
    const placed = aligned.lines.filter((l) => l.startSec !== null).length;
    const how = result.cached ? "dùng lại kết quả nghe lần trước" : `Whisper nghe mất ${formatDuration(result.elapsedSec)}`;
    const check = aligned.doubtful.length > 0 ? ` · ${aligned.doubtful.length} câu ⚠ cần nghe lại` : "";
    return `Đã khớp ${placed}/${lines.length} câu${check} (${how}). Nghe thử vài câu bằng ▶ rồi bấm Lưu.`;
  };
  const autoAlign = useWhisperJob<{ texts: string[]; result: AlignResult }>(({ texts, result }) => applyResult(texts, result));

  useEffect(() => {
    listRef.current?.querySelector(`[data-line="${cursor}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [cursor]);

  const setStart = (i: number, startSec: number | null) => {
    onChange(lines.map((l, k) => (k === i ? { ...l, startSec, endSec: null } : l)));
    if (doubtful.has(i)) setDoubtful(new Set([...doubtful].filter((k) => k !== i)));
  };

  const mark = () => {
    const t = Math.max(0, (audioRef.current?.currentTime ?? 0) - SYNC_REACTION_SEC);
    if (cursor >= lines.length) {
      // After the last line: Enter marks where the last line ends.
      if (lines.length > 0) onChange(lines.map((l, k) => (k === lines.length - 1 ? { ...l, endSec: t + SYNC_REACTION_SEC } : l)));
      return;
    }
    setStart(cursor, t);
    setCursor(cursor + 1);
  };

  const undo = () => {
    if (cursor === 0) return;
    const back = cursor - 1;
    const old = lines[back].startSec;
    setStart(back, null);
    setCursor(back);
    if (old !== null) actions.seekTo(Math.max(0, old - SEEK_SMALL_SEC));
  };

  const nudge = (i: number, delta: number) => {
    const start = lines[i]?.startSec;
    if (start === null || start === undefined) return;
    setStart(i, Math.max(0, Math.round((start + delta) * 100) / 100));
  };

  const playLine = (i: number) => {
    const line = timed[i];
    if (line?.startSec != null && line.endSec != null) actions.playRange(line.startSec, line.endSec);
  };

  useKeyboardShortcuts({
    onCtrlTap: () => actions.seekBy(-CTRL_REWIND_SEC),
    onKey: (key) => {
      switch (key) {
        case "Enter":
          mark();
          return true;
        case "Backspace":
          undo();
          return true;
        case " ":
          actions.togglePlay();
          return true;
        case "ArrowLeft":
          actions.seekBy(-SEEK_SMALL_SEC);
          return true;
        case "ArrowRight":
          actions.seekBy(SEEK_SMALL_SEC);
          return true;
        case "ArrowUp":
          setCursor((c) => Math.max(0, c - 1));
          return true;
        case "ArrowDown":
          setCursor((c) => Math.min(lines.length, c + 1));
          return true;
        case ",":
          nudge(cursor, -SYNC_NUDGE_SEC);
          return true;
        case ".":
          nudge(cursor, SYNC_NUDGE_SEC);
          return true;
        case "p":
        case "P":
          playLine(cursor);
          return true;
        case "[":
          actions.changeRate(-RATE_STEP);
          return true;
        case "]":
          actions.changeRate(RATE_STEP);
          return true;
        default:
          return false;
      }
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <audio ref={audioRef} src={src} preload="auto" />

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-control border border-line bg-surface/95 px-4 py-3 shadow-soft backdrop-blur">
        <button
          type="button"
          onClick={actions.togglePlay}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-on-accent shadow-soft"
          aria-label={playing ? "Dừng" : "Phát"}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <span className="font-mono tabular-nums">
          {formatPreciseTime(currentTime)} / {formatPreciseTime(duration)}
        </span>
        <span className="flex gap-1">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => actions.setRate(r)}
              className={`rounded-control border px-2 py-0.5 text-sm ${rate === r ? "border-accent bg-accent text-on-accent shadow-soft" : "border-line-strong/60"}`}
            >
              {formatRate(r)}
            </button>
          ))}
        </span>
        <span className="ml-auto text-sm text-ink-muted">
          Đã khớp {synced}/{lines.length} câu
          {doubtful.size > 0 && <span className="text-honey-ink"> · {doubtful.size} ⚠</span>}
        </span>
        <button
          type="button"
          onClick={mark}
          className="rounded-control bg-success px-3 py-1.5 text-sm font-semibold text-on-success shadow-soft lift"
          title="Phím Enter"
        >
          Câu này bắt đầu (Enter)
        </button>
      </div>

      <AutoAlignBar
        status={autoAlign.status}
        message={autoAlign.message}
        installed={autoAlign.installed}
        elapsedSec={autoAlign.elapsedSec}
        estimateSec={estimatedAlignSeconds(duration, autoAlign.secondsPerAudioSecond)}
        onStart={(force) => {
          const texts = lines.map((l) => l.text);
          autoAlign.run((signal) => alignTranscript(trackId, texts, force, signal).then((result) => ({ texts, result })));
        }}
        onCancel={() => autoAlign.cancel("Đã hủy: Whisper đã dừng, các mốc giữ nguyên.")}
      />

      <details className="text-sm text-ink-muted">
        <summary className="cursor-pointer">Cách khớp thời gian và phím tắt</summary>
        <p className="mt-2">
          Bấm phát, mỗi khi nghe câu được tô xanh bắt đầu thì bấm <b>Enter</b>. Nghe chậm 0.75x nếu cần; lỡ tay thì
          Backspace. Xong thì bấm Lưu ở trên.
        </p>
        <p className="mt-2">
          Hoặc bấm <b>Tự khớp bằng Whisper</b>: máy tự đặt mốc cho mọi câu. Câu có dấu ⚠ là câu Whisper không chắc:
          nghe lại bằng ▶ và chỉnh bằng −/+ (dấu ⚠ mất khi bạn sửa mốc). Whisper nhớ những gì đã nghe, nên sửa lời thoại
          rồi tự khớp lại chỉ mất vài giây.
        </p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {SYNC_SHORTCUTS.map((s) => (
            <li key={s.keys}>
              <kbd className="rounded border px-1 font-mono text-xs">{s.keys}</kbd> {s.action}
            </li>
          ))}
        </ul>
      </details>

      <ol ref={listRef} className="flex flex-col rounded-control border border-line bg-surface">
        {lines.map((line, i) => (
          <li
            key={i}
            data-line={i}
            onClick={() => setCursor(i)}
            // On a phone the buttons take the first row and the sentence the full width below.
            className={`flex cursor-pointer items-start gap-3 border-l-4 px-3 py-2 text-sm max-sm:flex-wrap ${
              i === cursor
                ? "border-success bg-success-soft"
                : i === playingLine
                  ? "border-accent bg-accent-soft/60"
                  : "border-transparent"
            }`}
          >
            <span className="flex w-36 shrink-0 items-center gap-1 font-mono text-xs pointer-coarse:w-auto">
              <button type="button" title={`Sớm ${SYNC_NUDGE_SEC}s`} onClick={(e) => (e.stopPropagation(), nudge(i, -SYNC_NUDGE_SEC))} className={`rounded px-1 hover:bg-sunken ${touchTarget}`}>
                −
              </button>
              <span className={`w-16 text-center ${line.startSec === null ? "text-ink-faint" : ""}`}>
                {line.startSec !== null ? formatPreciseTime(line.startSec) : "—"}
              </span>
              <button type="button" title={`Muộn ${SYNC_NUDGE_SEC}s`} onClick={(e) => (e.stopPropagation(), nudge(i, SYNC_NUDGE_SEC))} className={`rounded px-1 hover:bg-sunken ${touchTarget}`}>
                +
              </button>
              <button
                type="button"
                title="Nghe câu này"
                disabled={timed[i].startSec === null || timed[i].endSec === null}
                onClick={(e) => (e.stopPropagation(), playLine(i))}
                className={`rounded px-1 hover:bg-sunken disabled:opacity-30 ${touchTarget}`}
              >
                ▶
              </button>
            </span>
            <span className="flex-1 max-sm:order-last max-sm:basis-full">
              {doubtful.has(i) && (
                <span className="mr-1 text-honey-ink" title="Whisper không chắc câu này: nghe lại bằng ▶ rồi chỉnh −/+">
                  ⚠
                </span>
              )}
              {line.speaker && <b className="mr-1">{line.speaker}:</b>}
              {line.text}
            </span>
            {line.startSec !== null && (
              <button type="button" title="Bỏ mốc" onClick={(e) => (e.stopPropagation(), setStart(i, null))} className={`text-xs text-ink-faint hover:text-danger-strong max-sm:ml-auto ${touchTarget}`}>
                ×
              </button>
            )}
          </li>
        ))}
        <li
          data-line={lines.length}
          onClick={() => setCursor(lines.length)}
          className={`border-l-4 px-3 py-2 text-xs text-ink-muted ${cursor === lines.length ? "border-success bg-success-soft" : "border-transparent"}`}
        >
          Hết bài — Enter ở đây đánh dấu chỗ câu cuối kết thúc
          {lines.at(-1)?.endSec != null && ` (${formatPreciseTime(lines.at(-1)!.endSec!)})`}
        </li>
      </ol>
    </div>
  );
}
