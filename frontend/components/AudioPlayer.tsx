"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useListeningTimer } from "@/hooks/useListeningTimer";
import { useTranscript } from "@/hooks/useTranscript";
import { useWaveform } from "@/hooks/useWaveform";
import { formatPreciseTime, formatRate } from "@/lib/format";
import {
  CLIP_AFTER_SEC,
  CLIP_BEFORE_SEC,
  DEFAULT_WAVEFORM_ZOOM,
  RATE_STEP,
  REPEAT_OPTIONS,
  SEEK_LARGE_SEC,
  SEEK_SMALL_SEC,
  WAVEFORM_ZOOMS,
  type WaveformZoom,
} from "@/lib/shortcuts";
import { lineAt, withLineEnds } from "@/lib/transcript";
import { BookmarksPanel } from "./player/BookmarksPanel";
import { TrackWordsPanel, type WordDraft } from "./player/TrackWordsPanel";
import { TranscriptPanel } from "./player/TranscriptPanel";
import { Waveform } from "./player/Waveform";
import { ProgressBar } from "./ProgressBar";
import { ShortcutHelp } from "./ShortcutHelp";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card } from "./ui/Card";
import { Chip } from "./ui/Chip";
import { Notice } from "./ui/Notice";

export interface PlaybackSnapshot {
  positionSec: number;
  playbackRate: number;
}

interface AudioPlayerProps {
  trackId: number;
  trackTitle: string;
  src: string;
  initialPosition?: number;
  initialRate?: number;
  /** Title and track details, shown at the top of the player card. */
  header?: React.ReactNode;
  onDuration?: (duration: number) => void;
  /** Called every few seconds while playing, on pause, and when the page closes (keepalive). */
  onSave?: (snapshot: PlaybackSnapshot, keepalive: boolean) => void;
}

const SAVE_EVERY_MS = 5000;
const RATE_PRESETS = [0.5, 0.75, 0.9, 1, 1.25, 1.5];

const zoomLabel = (zoom: WaveformZoom) => (zoom === "full" ? "Toàn bài" : `${zoom}s`);

export function AudioPlayer({
  trackId,
  trackTitle,
  src,
  initialPosition,
  initialRate,
  header,
  onDuration,
  onSave,
}: AudioPlayerProps) {
  const { audioRef, state, actions } = useAudioPlayer({ initialPosition, initialRate, onDuration });
  const { playing, currentTime, duration, rate, volume, muted, loop, error } = state;
  const marks = useBookmarks(trackId);
  const waveform = useWaveform(trackId, src);
  const [zoom, setZoom] = useState<WaveformZoom>(DEFAULT_WAVEFORM_ZOOM);
  const [focusBookmarkId, setFocusBookmarkId] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ text: string; id: number } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const bookmarkTimes = marks.bookmarks.map((b) => b.timeSec);
  const transcript = useTranscript(trackId);
  const lines = useMemo(
    () => (transcript.status === "ready" ? withLineEnds(transcript.transcript.lines, duration || null) : []),
    [transcript, duration],
  );
  const currentLine = lineAt(lines, currentTime);
  const [autoPause, setAutoPause] = useState(false);
  const [wordDraft, setWordDraft] = useState<WordDraft | null>(null);
  useListeningTimer(trackId, playing);

  // Auto-pause: plan a stop at the end of the line being played. (setPauseAt is stable;
  // the actions object is not, so it must not be a dependency.)
  const { setPauseAt } = actions;
  useEffect(() => {
    if (!autoPause) setPauseAt(null);
  }, [autoPause, setPauseAt]);
  useEffect(() => {
    if (autoPause && currentLine >= 0) setPauseAt(lines[currentLine].endSec);
  }, [autoPause, currentLine, lines, setPauseAt]);

  /**
   * P: the line playing now, or the one just heard. Paused right after a line start means
   * playback stopped at the end of the previous line (auto-pause): replay that one.
   */
  const replayLine = () => {
    const audio = audioRef.current;
    const t = audio?.currentTime ?? 0;
    const justStopped = audio?.paused && currentLine > 0 && t - (lines[currentLine].startSec ?? 0) < 0.5;
    const index = justStopped
      ? currentLine - 1
      : currentLine >= 0
        ? currentLine
        : lines.findLastIndex((l) => l.endSec !== null && l.endSec <= t + 0.05);
    const line = lines[index];
    if (line?.startSec == null || line.endSec == null) return;
    actions.playRange(line.startSec, line.endSec);
    show(`↺ Câu ${index + 1}`);
  };

  /**
   * V: a new card from what is on screen. The word is the selected text; the example and the
   * clip are the transcript line the selection is in, else the line playing, else the last
   * seconds of sound.
   */
  const captureDraft = (): WordDraft => {
    const selection = window.getSelection();
    const word = (selection?.toString() ?? "").trim().split("\n")[0].slice(0, 200);
    const anchor = selection?.anchorNode;
    const lineEl = (anchor instanceof Element ? anchor : anchor?.parentElement)?.closest<HTMLElement>("[data-line]");
    const index = lineEl ? Number(lineEl.dataset.line) : currentLine;
    const line = lines[index];
    const t = audioRef.current?.currentTime ?? 0;
    const timed = line?.startSec != null && line.endSec != null;
    return {
      id: Date.now(),
      word,
      example: line?.text ?? "",
      clipStartSec: timed ? line.startSec! : Math.max(0, t - CLIP_BEFORE_SEC),
      clipEndSec: timed ? line.endSec! : t + CLIP_AFTER_SEC,
    };
  };

  const openWordForm = () => {
    audioRef.current?.pause(); // typing the meaning needs quiet
    setWordDraft(captureDraft());
  };

  const addBookmark = async () => {
    const t = audioRef.current?.currentTime ?? 0;
    const created = await marks.add(t);
    if (created) {
      setFocusBookmarkId(created.id);
      show(`🔖 ${formatPreciseTime(created.timeSec)}`);
    }
  };

  const jumpBookmark = (direction: -1 | 1) => {
    const t = audioRef.current?.currentTime ?? 0;
    // Going back skips a bookmark we are just past, so repeated presses keep moving.
    const target =
      direction < 0
        ? [...bookmarkTimes].reverse().find((b) => b < t - 0.5)
        : bookmarkTimes.find((b) => b > t + 0.05);
    if (target === undefined) return;
    actions.seekTo(target);
    show(`🔖 ${formatPreciseTime(target)}`);
  };

  const show = useCallback((text: string) => setFlash({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 700);
    return () => clearTimeout(timer);
  }, [flash]);

  // --- Saving progress -------------------------------------------------------
  const onSaveRef = useRef(onSave);
  const lastSaved = useRef<PlaybackSnapshot | null>(null);
  useEffect(() => {
    onSaveRef.current = onSave;
  });

  const save = useCallback(
    (keepalive = false) => {
      const audio = audioRef.current;
      if (!audio || !onSaveRef.current || !Number.isFinite(audio.duration)) return;
      const snapshot = { positionSec: audio.currentTime, playbackRate: audio.playbackRate };
      const prev = lastSaved.current;
      if (prev && Math.abs(prev.positionSec - snapshot.positionSec) < 0.5 && prev.playbackRate === snapshot.playbackRate) {
        return;
      }
      lastSaved.current = snapshot;
      onSaveRef.current(snapshot, keepalive);
    },
    [audioRef],
  );

  useEffect(() => {
    if (!playing) {
      save();
      return;
    }
    const timer = setInterval(() => save(), SAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [playing, save]);

  useEffect(() => {
    save();
  }, [rate, save]);

  useEffect(() => {
    const onHide = () => save(true);
    const onVisibility = () => document.visibilityState === "hidden" && save(true);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
      save(true); // leaving the page inside the app
    };
  }, [save]);

  // --- Keyboard --------------------------------------------------------------
  const back = (sec: number) => {
    actions.seekBy(-sec);
    show(`⟲ ${sec}s`);
  };
  const forward = (sec: number) => {
    actions.seekBy(sec);
    show(`${sec}s ⟳`);
  };

  useKeyboardShortcuts({
    onCtrlTap: () => back(SEEK_SMALL_SEC),
    onKey: (key, event) => {
      if (/^[0-9]$/.test(key)) {
        actions.seekToFraction(Number(key) / 10);
        show(`${Number(key) * 10}%`);
        return true;
      }
      switch (key) {
        case " ":
          actions.togglePlay();
          return true;
        case "ArrowLeft":
          back(event.shiftKey ? SEEK_SMALL_SEC : SEEK_LARGE_SEC);
          return true;
        case "ArrowRight":
          forward(event.shiftKey ? SEEK_SMALL_SEC : SEEK_LARGE_SEC);
          return true;
        case "[":
          actions.changeRate(-RATE_STEP);
          return true;
        case "]":
          actions.changeRate(RATE_STEP);
          return true;
        case "\\":
          actions.setRate(1);
          show("1x");
          return true;
        case "m":
        case "M":
          actions.toggleMute();
          return true;
        case "a":
        case "A":
          actions.markA();
          show("A");
          return true;
        case "b":
        case "B":
          actions.markB();
          show("B");
          return true;
        case "l":
        case "L":
          actions.toggleLoop();
          return true;
        case "c":
        case "C":
          actions.clearLoop();
          return true;
        case "n":
        case "N":
          void addBookmark();
          return true;
        case ",":
          jumpBookmark(-1);
          return true;
        case ".":
          jumpBookmark(1);
          return true;
        case "z":
        case "Z": {
          const next = WAVEFORM_ZOOMS[(WAVEFORM_ZOOMS.indexOf(zoom) + 1) % WAVEFORM_ZOOMS.length];
          setZoom(next);
          show(zoomLabel(next));
          return true;
        }
        case "t":
        case "T":
          if (!lines.some((l) => l.startSec !== null)) return false;
          setAutoPause((v) => !v);
          show(autoPause ? "Tắt tự dừng" : "Tự dừng sau mỗi câu");
          return true;
        case "p":
        case "P":
          replayLine();
          return true;
        case "v":
        case "V":
          openWordForm();
          return true;
        case "?":
          setShowHelp((v) => !v);
          return true;
        default:
          return false;
      }
    },
  });

  // Show the speed change that [ and ] made.
  const firstRate = useRef(true);
  useEffect(() => {
    if (firstRate.current) {
      firstRate.current = false;
      return;
    }
    show(formatRate(rate));
  }, [rate, show]);

  const hasLoop = loop.a !== null && loop.b !== null;

  return (
    <div className="flex flex-col gap-5">
      <audio ref={audioRef} src={src} preload="auto" />

      <Card as="article" padding="lg" className="flex flex-col gap-5">
        {header}

        {error && <Notice>{error}</Notice>}

        <div className="relative flex flex-col gap-4">
          {flash && (
            <div
              key={flash.id}
              className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 animate-seek-flash rounded-full bg-accent px-4 py-1.5 font-mono text-lg font-semibold text-on-accent shadow-raised"
            >
              {flash.text}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">
                {waveform.status === "computing" && "Đang tạo dạng sóng (chỉ lần đầu)…"}
                {waveform.status === "loading" && "Đang tải dạng sóng…"}
                {waveform.status === "unavailable" && waveform.reason}
              </span>
              {waveform.status === "ready" && (
                <div className="flex items-center gap-1" title="Phím Z">
                  {WAVEFORM_ZOOMS.map((z) => (
                    <Chip key={z} mono active={zoom === z} onClick={() => setZoom(z)}>
                      {zoomLabel(z)}
                    </Chip>
                  ))}
                </div>
              )}
            </div>
            {waveform.status === "ready" && duration > 0 && (
              <Waveform
                peaks={waveform.peaks}
                pointsPerSec={waveform.pointsPerSec}
                duration={duration}
                currentTime={currentTime}
                zoom={zoom}
                loopA={loop.a}
                loopB={loop.b}
                loopEnabled={loop.enabled}
                bookmarkTimes={bookmarkTimes}
                onSeek={actions.seekTo}
              />
            )}
          </div>

          <ProgressBar
            currentTime={currentTime}
            duration={duration}
            loopA={loop.a}
            loopB={loop.b}
            loopEnabled={loop.enabled}
            bookmarkTimes={bookmarkTimes}
            onSeek={actions.seekTo}
          />

          {/* Transport: the play button is the one strong accent of the page. */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2">
            <ControlButton label={`Lùi ${SEEK_LARGE_SEC} giây (←)`} onClick={() => back(SEEK_LARGE_SEC)}>
              −{SEEK_LARGE_SEC}s
            </ControlButton>
            <ControlButton label={`Lùi ${SEEK_SMALL_SEC} giây (Ctrl)`} onClick={() => back(SEEK_SMALL_SEC)}>
              −{SEEK_SMALL_SEC}s
            </ControlButton>
            <button
              type="button"
              onClick={actions.togglePlay}
              aria-label={playing ? "Dừng (Space)" : "Phát (Space)"}
              title={playing ? "Dừng (Space)" : "Phát (Space)"}
              className={`lift mx-1 flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-raised ${
                playing ? "ring-4 ring-accent/35" : ""
              }`}
            >
              {playing ? (
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
                  <rect x="6" y="5" width="4" height="14" rx="1.5" />
                  <rect x="14" y="5" width="4" height="14" rx="1.5" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden>
                  <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
                </svg>
              )}
            </button>
            <ControlButton label={`Tiến ${SEEK_SMALL_SEC} giây (Shift + →)`} onClick={() => forward(SEEK_SMALL_SEC)}>
              +{SEEK_SMALL_SEC}s
            </ControlButton>
            <ControlButton label={`Tiến ${SEEK_LARGE_SEC} giây (→)`} onClick={() => forward(SEEK_LARGE_SEC)}>
              +{SEEK_LARGE_SEC}s
            </ControlButton>
          </div>
        </div>
      </Card>

      <TranscriptPanel
        trackId={trackId}
        transcript={transcript}
        lines={lines}
        currentTime={currentTime}
        autoPause={autoPause}
        onToggleAutoPause={() => setAutoPause((v) => !v)}
        seekTo={actions.seekTo}
        playRange={actions.playRange}
        audioRef={audioRef}
        loop={loop}
      />

      <TrackWordsPanel
        trackId={trackId}
        trackTitle={trackTitle}
        draft={wordDraft}
        captureDraft={captureDraft}
        onDraft={setWordDraft}
        playRange={actions.playRange}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Speed: a badge when not at 1x, so a slowed-down track is never forgotten. */}
        <Panel
          title="Tốc độ"
          badge={<Badge tone={Math.abs(rate - 1) < 0.001 ? "neutral" : "accent"}>{formatRate(rate)}</Badge>}
          hint="[ ]  \"
        >
          <div className="flex flex-wrap gap-1.5">
            {RATE_PRESETS.map((r) => (
              <Chip key={r} mono active={Math.abs(rate - r) < 0.001} onClick={() => actions.setRate(r)}>
                {formatRate(r)}
              </Chip>
            ))}
          </div>
        </Panel>

        {/* Volume */}
        <Panel
          title="Âm lượng"
          badge={<Badge tone={muted ? "honey" : "neutral"}>{muted ? "đang tắt" : `${Math.round(volume * 100)}%`}</Badge>}
          hint="M"
        >
          <div className="flex items-center gap-3">
            <Chip active={muted} tone="honey" onClick={actions.toggleMute}>
              {muted ? "Bật tiếng" : "Tắt tiếng"}
            </Chip>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => actions.setVolume(Number(e.target.value))}
              onPointerUp={(e) => e.currentTarget.blur()}
              aria-label="Âm lượng"
              className="w-full"
            />
          </div>
        </Panel>

        {/* A-B loop: honey while it is looping */}
        <Panel
          title="Lặp đoạn A-B"
          badge={
            loop.enabled && (
              <Badge tone="honey">
                Đang lặp · lần {loop.played}
                {loop.repeat !== Infinity && `/${loop.repeat}`}
              </Badge>
            )
          }
          hint="A  B  L  C"
          tone={loop.enabled ? "honey" : "surface"}
          className="sm:col-span-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip mono onClick={actions.markA}>A {loop.a !== null ? formatPreciseTime(loop.a) : "—"}</Chip>
            <Chip mono onClick={actions.markB}>B {loop.b !== null ? formatPreciseTime(loop.b) : "—"}</Chip>
            <Chip mono active={loop.enabled} tone="honey" disabled={!hasLoop} onClick={actions.toggleLoop}>
              {loop.enabled ? "Đang lặp" : "Lặp"}
            </Chip>
            <Chip mono disabled={loop.a === null} onClick={actions.clearLoop}>
              Xóa
            </Chip>
            <span className="mx-1 h-5 w-px bg-line" />
            <span className="text-sm text-ink-muted">Số lần:</span>
            {REPEAT_OPTIONS.map((n) => (
              <Chip key={n} mono active={loop.repeat === n} onClick={() => actions.setRepeat(n)}>
                {n === Infinity ? "∞" : n}
              </Chip>
            ))}
          </div>
        </Panel>
      </div>

      <BookmarksPanel
        bookmarks={marks.bookmarks}
        error={marks.error}
        currentTime={currentTime}
        focusId={focusBookmarkId}
        onAdd={() => void addBookmark()}
        onSeek={actions.seekTo}
        onNote={(id, note) => void marks.setNote(id, note)}
        onRemove={(id) => void marks.remove(id)}
      />

      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowHelp((v) => !v)}>
          {showHelp ? "Ẩn bảng phím tắt" : "Xem bảng phím tắt (?)"}
        </Button>
        {showHelp && (
          <Card className="animate-fade-in">
            <ShortcutHelp />
          </Card>
        )}
      </div>
    </div>
  );
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="lift h-11 min-w-12 rounded-full border border-line bg-surface px-2.5 font-mono sm:min-w-14 sm:px-3 text-sm font-semibold tabular-nums text-ink shadow-soft"
    >
      {children}
    </button>
  );
}

function Panel({
  title,
  badge,
  hint,
  tone = "surface",
  className = "",
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  hint?: string;
  tone?: "surface" | "honey";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card tone={tone} className={className}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          {title} {badge}
        </h3>
        {hint && <span className="font-mono text-xs text-ink-muted">{hint}</span>}
      </div>
      {children}
    </Card>
  );
}
