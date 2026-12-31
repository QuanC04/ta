"use client";

import Link from "next/link";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import type { AudioPlayer, LoopState } from "@/hooks/useAudioPlayer";
import type { TranscriptState } from "@/hooks/useListenData";
import type { WaveformState } from "@/hooks/useWaveform";
import type { TranscriptLine, WordTimes } from "@/lib/api";
import { cx } from "@/lib/cx";
import { transcriptHref } from "@/lib/search";
import { lineAt } from "@/lib/transcript";
import type { TrackAudio } from "@/lib/track-audio";
import { lineWordStarts } from "@/lib/word-times";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { linkClass } from "../ui/link-styles";
import { SegmentedControl } from "../ui/SegmentedControl";
import { DictationPanel } from "./DictationPanel";
import { DeviceAudio } from "./dictation/DeviceAudio";
import { LineTranslation } from "./LineTranslation";
import { LineWords } from "./LineWords";
import { type ShadowSegment, ShadowingPanel } from "./ShadowingPanel";

export type TranscriptMode = "read" | "dictation" | "shadow";

const MODES = [
  ["read", "Lời thoại"],
  ["dictation", "Nghe chép"],
  ["shadow", "Shadowing"],
] as const;

interface TranscriptPanelProps {
  mode: TranscriptMode;
  onModeChange: (mode: TranscriptMode) => void;
  collapsed: boolean;
  onToggleTranscript: () => void;
  onEditTranscript: () => void;
  trackId: number;
  transcript: TranscriptState;
  /** transcript lines with their ends filled in */
  lines: TranscriptLine[];
  /** When each word is said: the playing line then lights up word by word. */
  wordTimes: WordTimes | null | undefined;
  waveform: WaveformState;
  buffer: AudioBuffer | null | undefined;
  source: TrackAudio | undefined;
  currentTime: number;
  autoPause: boolean;
  onToggleAutoPause: () => void;
  seekTo: (time: number) => void;
  playRange: (start: number, end: number) => void;
  dictation: Pick<AudioPlayer["actions"], "selectDictation" | "replayDictation">;
  audioRef: RefObject<HTMLAudioElement | null>;
  loop: LoopState;
  className?: string;
}

export function TranscriptPanel(props: TranscriptPanelProps) {
  const { trackId, transcript, lines, wordTimes, currentTime, autoPause, onToggleAutoPause, seekTo, playRange, audioRef, loop } =
    props;
  const { mode, collapsed } = props;
  const [shadowIndex, setShadowIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const current = lineAt(lines, currentTime);
  const wordStarts = useMemo(() => lineWordStarts(lines, wordTimes ?? null), [lines, wordTimes]);
  const currentWords = current >= 0 ? wordStarts[current] : null;
  const synced = lines.filter((l) => l.startSec !== null).length;
  const hasLines = transcript.status === "ready";

  // Keep the playing line in view, scrolling the list only (not the page).
  useEffect(() => {
    if (collapsed || mode !== "read" || current < 0) return;
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(`[data-line="${current}"]`);
    if (list && item) list.scrollTo({ top: item.offsetTop - list.clientHeight / 3, behavior: "smooth" });
  }, [current, mode, collapsed]);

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
    <Card className={cx("flex flex-col gap-3", props.className)}>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <SegmentedControl label="Chế độ học với lời thoại" value={mode} options={MODES} onChange={props.onModeChange} />
        {hasLines && mode === "read" && (
          <Button size="sm" onClick={props.onToggleTranscript} aria-expanded={!collapsed} aria-controls="transcript-lines">
            {collapsed ? "Mở lời thoại" : "Đóng lời thoại"}
          </Button>
        )}
        {hasLines && mode === "read" && (
          <label
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${
              autoPause ? "bg-accent-soft font-semibold text-ink" : "text-ink-muted"
            }`}
            title="Phím T"
          >
            <input type="checkbox" checked={autoPause} onChange={onToggleAutoPause} disabled={synced === 0} />
            Tự dừng sau mỗi câu (T)
          </label>
        )}
        <span className="ml-auto text-xs text-ink-muted">
          {hasLines && `${synced}/${lines.length} câu đã khớp · `}
          <Link
            href={transcriptHref(trackId)}
            prefetch={false}
            onNavigate={(event) => {
              event.preventDefault();
              props.onEditTranscript();
            }}
            className={linkClass}
          >
            {hasLines ? (synced < lines.length ? "Khớp thời gian" : "Sửa lời thoại") : "Thêm lời thoại"}
          </Link>
        </span>
      </div>

      {transcript.status === "loading" && <p className="text-sm text-ink-muted">Đang tải lời thoại…</p>}
      {transcript.status === "error" && <p className="text-sm text-danger-strong">Không tải được lời thoại.</p>}
      {transcript.status === "none" && mode !== "shadow" && (
        <p className="text-sm text-ink-muted">
          Bài này chưa có lời thoại. Bấm &quot;Thêm lời thoại&quot; để nhập từ PDF, tải lên file .srt / .vtt / .txt hoặc dán chữ.
        </p>
      )}

      {hasLines && mode === "read" && (
        // Beside the player (wide screens) the list fills the card's height instead.
        <ol id="transcript-lines" ref={listRef} className={collapsed ? "hidden" : "relative flex max-h-96 min-h-0 flex-col gap-1 overflow-y-auto p-1 pr-2 lg:max-h-none"}>
          {!collapsed && lines.map((line, i) => {
            const timedLine = line.startSec !== null;
            return (
              <li key={i} data-line={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1">
                <button
                  type="button"
                  disabled={!timedLine}
                  onClick={() => line.startSec !== null && seekTo(line.startSec)}
                  className={`${LINE} ${
                    i === current ? LINE_CURRENT : timedLine ? "hover:bg-sunken" : "cursor-default text-ink-faint"
                  }`}
                >
                  {/* A turn split into sentences names its speaker once. */}
                  {line.speaker && line.speaker !== lines[i - 1]?.speaker && <b className="mr-1.5">{line.speaker}:</b>}
                  {i === current && currentWords ? (
                    <LineWords text={line.text} starts={currentWords} time={currentTime} />
                  ) : (
                    line.text
                  )}
                </button>
                <LineTranslation text={line.text} compact />
              </li>
            );
          })}
        </ol>
      )}

      {hasLines && mode === "dictation" && (
        <div className="min-h-0 overflow-y-auto">
          {wordTimes === undefined || props.buffer === undefined || !props.source ? (
            <p className="text-sm text-ink-muted">Đang chuẩn bị đoạn nghe…</p>
          ) : (
            <DictationPanel
              key={trackId}
              buffer={props.buffer}
              trackId={trackId}
              lines={lines}
              wordTimes={wordTimes}
              waveform={props.waveform}
              startIndex={Math.max(0, current)}
              selectDictation={props.dictation.selectDictation}
              replayDictation={props.dictation.replayDictation}
            />
          )}
        </div>
      )}

      {props.source?.canSave && (props.buffer || props.source.saved) && (
        <DeviceAudio source={props.source} hidden={mode !== "dictation" || !hasLines} />
      )}

      {mode === "shadow" && (
        <div className="min-h-0 overflow-y-auto">
          <ShadowingPanel
            segment={shadowSegment}
            audioRef={audioRef}
            playRange={playRange}
            onPrev={usingLines && shadowFrom > 0 ? () => setShadowIndex(shadowFrom - 1) : undefined}
            onNext={usingLines && shadowFrom < lines.length - 1 ? () => setShadowIndex(shadowFrom + 1) : undefined}
          />
        </div>
      )}
    </Card>
  );
}

/**
 * The playing line: a peach layer (with a peach bar on the left) fades in behind the text.
 * Only opacity changes, so following the audio stays cheap.
 */
const LINE =
  "relative isolate w-full rounded-control px-4 py-1.5 text-left leading-relaxed " +
  "before:absolute before:inset-0 before:-z-10 before:rounded-[inherit] before:bg-accent-soft before:shadow-soft before:opacity-0 before:content-[''] " +
  "after:absolute after:inset-y-2 after:left-1 after:w-1 after:rounded-full after:bg-accent-strong after:opacity-0 after:content-[''] " +
  "before:transition-opacity after:transition-opacity before:duration-(--duration-highlight) after:duration-(--duration-highlight)";
const LINE_CURRENT = "text-ink before:opacity-100 after:opacity-100";
