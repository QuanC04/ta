"use client";

import Link from "next/link";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { LoopState } from "@/hooks/useAudioPlayer";
import type { TranscriptState } from "@/hooks/useTranscript";
import type { TranscriptLine } from "@/lib/api";
import { lineAt } from "@/lib/transcript";
import { DictationPanel } from "./DictationPanel";
import { type ShadowSegment, ShadowingPanel } from "./ShadowingPanel";

type Mode = "read" | "dictation" | "shadow";

interface TranscriptPanelProps {
  trackId: number;
  transcript: TranscriptState;
  /** transcript lines with their ends filled in */
  lines: TranscriptLine[];
  currentTime: number;
  autoPause: boolean;
  onToggleAutoPause: () => void;
  seekTo: (time: number) => void;
  playRange: (start: number, end: number) => void;
  audioRef: RefObject<HTMLAudioElement | null>;
  loop: LoopState;
}

export function TranscriptPanel(props: TranscriptPanelProps) {
  const { trackId, transcript, lines, currentTime, autoPause, onToggleAutoPause, seekTo, playRange, audioRef, loop } = props;
  const [mode, setMode] = useState<Mode>("read");
  const [shadowIndex, setShadowIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const current = lineAt(lines, currentTime);
  const synced = lines.filter((l) => l.startSec !== null).length;
  const hasLines = transcript.status === "ready";

  // Keep the playing line in view, scrolling the list only (not the page).
  useEffect(() => {
    if (mode !== "read" || current < 0) return;
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(`[data-line="${current}"]`);
    if (list && item) list.scrollTo({ top: item.offsetTop - list.clientHeight / 3, behavior: "smooth" });
  }, [current, mode]);

  const shadowFrom = shadowIndex ?? Math.max(0, current);
  const shadowLine = lines[shadowFrom];
  const shadowSegment: ShadowSegment | null =
    shadowLine?.startSec != null && shadowLine.endSec != null
      ? {
          start: shadowLine.startSec,
          end: shadowLine.endSec,
          text: shadowLine.text,
          speaker: shadowLine.speaker,
          title: `Câu ${shadowFrom + 1}/${lines.length}`,
        }
      : loop.a !== null && loop.b !== null
        ? { start: loop.a, end: loop.b, title: "Đoạn A-B" }
        : null;
  const usingLines = shadowSegment?.text !== undefined;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-zinc-300 text-sm dark:border-zinc-700">
          {(
            [
              ["read", "Lời thoại"],
              ["dictation", "Nghe chép"],
              ["shadow", "Shadowing"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`px-3 py-1 ${mode === value ? "bg-indigo-600 text-white" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
            >
              {text}
            </button>
          ))}
        </div>
        {hasLines && mode === "read" && (
          <label className="flex items-center gap-1 text-sm" title="Phím T">
            <input type="checkbox" checked={autoPause} onChange={onToggleAutoPause} disabled={synced === 0} />
            Tự dừng sau mỗi câu (T)
          </label>
        )}
        <span className="ml-auto text-xs text-zinc-500">
          {hasLines && `${synced}/${lines.length} câu đã khớp · `}
          <Link href={`/listen/${trackId}/transcript`} className="text-indigo-600 hover:underline dark:text-indigo-400">
            {hasLines ? (synced < lines.length ? "Khớp thời gian" : "Sửa lời thoại") : "Thêm lời thoại"}
          </Link>
        </span>
      </div>

      {transcript.status === "loading" && <p className="text-sm text-zinc-500">Đang tải lời thoại…</p>}
      {transcript.status === "error" && <p className="text-sm text-red-600">Không tải được lời thoại.</p>}
      {transcript.status === "none" && mode !== "shadow" && (
        <p className="text-sm text-zinc-500">
          Bài này chưa có lời thoại. Nhập từ PDF ở trang thư mục, hoặc tải lên file .srt / .vtt / .txt.
        </p>
      )}

      {hasLines && mode === "read" && (
        <ol ref={listRef} className="relative flex max-h-96 flex-col gap-0.5 overflow-y-auto pr-1">
          {lines.map((line, i) => {
            const timedLine = line.startSec !== null;
            return (
              <li key={i} data-line={i}>
                <button
                  type="button"
                  disabled={!timedLine}
                  onClick={() => line.startSec !== null && seekTo(line.startSec)}
                  className={`w-full rounded-lg px-3 py-1.5 text-left leading-relaxed transition ${
                    i === current
                      ? "bg-indigo-100 text-indigo-950 dark:bg-indigo-900/60 dark:text-indigo-50"
                      : timedLine
                        ? "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        : "cursor-default text-zinc-400"
                  }`}
                >
                  {line.speaker && <b className="mr-1.5">{line.speaker}:</b>}
                  {line.text}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {hasLines && mode === "dictation" && (
        <DictationPanel key={trackId} lines={lines} startIndex={Math.max(0, current)} playRange={playRange} />
      )}

      {mode === "shadow" && (
        <ShadowingPanel
          segment={shadowSegment}
          audioRef={audioRef}
          playRange={playRange}
          onPrev={usingLines && shadowFrom > 0 ? () => setShadowIndex(shadowFrom - 1) : undefined}
          onNext={usingLines && shadowFrom < lines.length - 1 ? () => setShadowIndex(shadowFrom + 1) : undefined}
        />
      )}
    </section>
  );
}
