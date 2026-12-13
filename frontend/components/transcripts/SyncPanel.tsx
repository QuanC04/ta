"use client";

import { useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import type { TranscriptLine } from "@/lib/api";
import { formatPreciseTime, formatRate } from "@/lib/format";
import { RATE_STEP, SEEK_SMALL_SEC, SYNC_NUDGE_SEC, SYNC_REACTION_SEC, SYNC_SHORTCUTS } from "@/lib/shortcuts";
import { lineAt, withLineEnds } from "@/lib/transcript";

interface SyncPanelProps {
  src: string;
  lines: TranscriptLine[];
  onChange: (lines: TranscriptLine[]) => void;
  onDuration?: (seconds: number) => void;
}

const RATES = [0.75, 0.9, 1];

/**
 * Manual sync: play the track and press Enter when each line starts. The selected line
 * (the cursor) gets the mark, then the cursor moves on.
 */
export function SyncPanel({ src, lines, onChange, onDuration }: SyncPanelProps) {
  const { audioRef, state, actions } = useAudioPlayer({ onDuration });
  const { playing, currentTime, duration, rate } = state;
  const firstUnsynced = lines.findIndex((l) => l.startSec === null);
  const [cursor, setCursor] = useState(firstUnsynced < 0 ? lines.length : firstUnsynced);
  const listRef = useRef<HTMLOListElement>(null);
  const timed = withLineEnds(lines, duration || null);
  const playingLine = lineAt(timed, currentTime);
  const synced = lines.filter((l) => l.startSec !== null).length;

  useEffect(() => {
    listRef.current?.querySelector(`[data-line="${cursor}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [cursor]);

  const setStart = (i: number, startSec: number | null) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, startSec, endSec: null } : l)));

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
    onCtrlTap: () => actions.seekBy(-SEEK_SMALL_SEC),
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

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
        <button
          type="button"
          onClick={actions.togglePlay}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-white"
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
              className={`rounded-lg border px-2 py-0.5 text-sm ${rate === r ? "border-indigo-600 bg-indigo-600 text-white" : "border-zinc-300 dark:border-zinc-700"}`}
            >
              {formatRate(r)}
            </button>
          ))}
        </span>
        <span className="ml-auto text-sm text-zinc-500">
          Đã khớp {synced}/{lines.length} câu
        </span>
        <button
          type="button"
          onClick={mark}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
          title="Phím Enter"
        >
          Câu này bắt đầu (Enter)
        </button>
      </div>

      <details className="text-sm text-zinc-600 dark:text-zinc-400">
        <summary className="cursor-pointer">Cách khớp thời gian và phím tắt</summary>
        <p className="mt-2">
          Bấm phát, mỗi khi nghe câu được tô xanh bắt đầu thì bấm <b>Enter</b>. Nghe chậm 0.75x nếu cần; lỡ tay thì
          Backspace. Xong thì bấm Lưu ở trên.
        </p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {SYNC_SHORTCUTS.map((s) => (
            <li key={s.keys}>
              <kbd className="rounded border px-1 font-mono text-xs">{s.keys}</kbd> {s.action}
            </li>
          ))}
        </ul>
      </details>

      <ol ref={listRef} className="flex flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {lines.map((line, i) => (
          <li
            key={i}
            data-line={i}
            onClick={() => setCursor(i)}
            className={`flex cursor-pointer items-start gap-3 border-l-4 px-3 py-2 text-sm ${
              i === cursor
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                : i === playingLine
                  ? "border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/30"
                  : "border-transparent"
            }`}
          >
            <span className="flex w-36 shrink-0 items-center gap-1 font-mono text-xs">
              <button type="button" title={`Sớm ${SYNC_NUDGE_SEC}s`} onClick={(e) => (e.stopPropagation(), nudge(i, -SYNC_NUDGE_SEC))} className="rounded px-1 hover:bg-zinc-200 dark:hover:bg-zinc-700">
                −
              </button>
              <span className={`w-16 text-center ${line.startSec === null ? "text-zinc-400" : ""}`}>
                {line.startSec !== null ? formatPreciseTime(line.startSec) : "—"}
              </span>
              <button type="button" title={`Muộn ${SYNC_NUDGE_SEC}s`} onClick={(e) => (e.stopPropagation(), nudge(i, SYNC_NUDGE_SEC))} className="rounded px-1 hover:bg-zinc-200 dark:hover:bg-zinc-700">
                +
              </button>
              <button
                type="button"
                title="Nghe câu này"
                disabled={timed[i].startSec === null || timed[i].endSec === null}
                onClick={(e) => (e.stopPropagation(), playLine(i))}
                className="rounded px-1 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-zinc-700"
              >
                ▶
              </button>
            </span>
            <span className="flex-1">
              {line.speaker && <b className="mr-1">{line.speaker}:</b>}
              {line.text}
            </span>
            {line.startSec !== null && (
              <button type="button" title="Bỏ mốc" onClick={(e) => (e.stopPropagation(), setStart(i, null))} className="text-xs text-zinc-400 hover:text-red-600">
                ×
              </button>
            )}
          </li>
        ))}
        <li
          data-line={lines.length}
          onClick={() => setCursor(lines.length)}
          className={`border-l-4 px-3 py-2 text-xs text-zinc-500 ${cursor === lines.length ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40" : "border-transparent"}`}
        >
          Hết bài — Enter ở đây đánh dấu chỗ câu cuối kết thúc
          {lines.at(-1)?.endSec != null && ` (${formatPreciseTime(lines.at(-1)!.endSec!)})`}
        </li>
      </ol>
    </div>
  );
}
