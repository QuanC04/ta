"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useListeningTimer } from "@/hooks/useListeningTimer";
import { type PlaybackSnapshot, usePlaybackSave } from "@/hooks/usePlaybackSave";
import { usePlayerFlash } from "@/hooks/usePlayerFlash";
import type { TranscriptState } from "@/hooks/useListenData";
import { useWaveform } from "@/hooks/useWaveform";
import { useDictationBuffer, useTrackAudio } from "@/hooks/useTrackAudio";
import type { Track } from "@/lib/api";
import { useWordTimes } from "@/hooks/useWordTimes";
import { formatPreciseTime, formatRate } from "@/lib/format";
import {
  CLIP_AFTER_SEC,
  CLIP_BEFORE_SEC,
  CTRL_REWIND_SEC,
  DEFAULT_WAVEFORM_ZOOM,
  RATE_STEP,
  SEEK_LARGE_SEC,
  SEEK_SMALL_SEC,
  WAVEFORM_ZOOMS,
  type WaveformZoom,
  waveformZoomLabel,
} from "@/lib/shortcuts";
import { lineAt, withLineEnds } from "@/lib/transcript";
import { BookmarksPanel } from "./player/BookmarksPanel";
import { LoopPanel } from "./player/LoopPanel";
import { PlayerFlash } from "./player/PlayerFlash";
import { SpeedPanel } from "./player/SpeedPanel";
import { TrackWordsPanel, type WordDraft } from "./player/TrackWordsPanel";
import { type TranscriptMode, TranscriptPanel } from "./player/TranscriptPanel";
import { TransportControls } from "./player/TransportControls";
import { VolumePanel } from "./player/VolumePanel";
import { WaveformSection } from "./player/WaveformSection";
import { ProgressBar } from "./ProgressBar";
import { ShortcutHelp } from "./ShortcutHelp";
import { Button } from "./ui/Button";
import { Card } from "./ui/Card";
import { Notice } from "./ui/Notice";

const TRANSCRIPT_HIDDEN_KEY = "ta.transcriptHidden";

interface AudioPlayerProps {
  transcript: TranscriptState;
  onEditTranscript: (snapshot: PlaybackSnapshot) => void;
  track: Track;
  initialPosition?: number;
  initialRate?: number;
  /** Play from initialPosition as soon as the audio loads. */
  autoPlay?: boolean;
  /** Title and track details, shown at the top of the player card. */
  header?: React.ReactNode;
  onDuration?: (duration: number) => void;
  /** Called every few seconds while playing, on pause, and when the page closes (keepalive). */
  onSave?: (snapshot: PlaybackSnapshot, keepalive: boolean) => void;
}

/**
 * The listening page below the track's title: player card, transcript, words of the track,
 * speed / volume / A-B loop, bookmarks and the shortcut table, all driven by the keys of
 * docs/PROJECT.md.
 */
export function AudioPlayer({
  transcript,
  onEditTranscript,
  track,
  initialPosition,
  initialRate,
  autoPlay,
  header,
  onDuration,
  onSave,
}: AudioPlayerProps) {
  const { id: trackId, title: trackTitle, sizeBytes } = track;
  const source = useTrackAudio(track);
  const { audioRef, state, actions } = useAudioPlayer({ initialPosition, initialRate, autoPlay, onDuration });
  const { playing, currentTime, duration, rate, volume, muted, loop, error } = state;
  const marks = useBookmarks(trackId);
  const waveform = useWaveform(trackId, sizeBytes, source);
  const [zoom, setZoom] = useState<WaveformZoom>(DEFAULT_WAVEFORM_ZOOM);
  const [focusBookmarkId, setFocusBookmarkId] = useState<number | null>(null);
  const { flash, show } = usePlayerFlash();
  const [showHelp, setShowHelp] = useState(false);
  const bookmarkTimes = marks.bookmarks.map((b) => b.timeSec);
  const [mode, setMode] = useState<TranscriptMode>("read");
  const canPractise = transcript.status === "ready" && transcript.transcript.lines.some(line => line.startSec !== null);
  const buffer = useDictationBuffer(mode === "dictation" && canPractise, source, duration, sizeBytes);
  const [hideTranscript, setHideTranscript] = useState(() => {
    try {
      return window.localStorage.getItem(TRANSCRIPT_HIDDEN_KEY) === "true";
    } catch {
      return false;
    }
  });
  const collapsed = hideTranscript && mode === "read" && transcript.status === "ready";
  const toggleTranscript = () => {
    setHideTranscript(!hideTranscript);
    try {
      window.localStorage.setItem(TRANSCRIPT_HIDDEN_KEY, String(!hideTranscript));
    } catch {
      // Private browsing may only allow the preference for this visit.
    }
  };
  const wordTimes = useWordTimes(trackId, transcript);
  const lines = useMemo(
    () => (transcript.status === "ready" ? withLineEnds(transcript.transcript.lines, duration || null) : []),
    [transcript, duration],
  );
  const currentLine = lineAt(lines, currentTime);
  const [autoPause, setAutoPause] = useState(false);
  const [wordDraft, setWordDraft] = useState<WordDraft | null>(null);
  useListeningTimer(trackId, playing);
  usePlaybackSave(audioRef, actions.position, playing, rate, onSave);

  // Auto-pause: plan a stop at the end of the line being played. (setPauseAt is stable;
  // the actions object is not, so it must not be a dependency.)
  const { setPauseAt } = actions;
  useEffect(() => {
    if (!autoPause) setPauseAt(null);
  }, [autoPause, setPauseAt]);
  useEffect(() => {
    // Dictation sets its own stop, which can be earlier than the end of the transcript line.
    if (mode !== "dictation" && autoPause && currentLine >= 0) setPauseAt(lines[currentLine].endSec);
  }, [mode, autoPause, currentLine, lines, setPauseAt]);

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
    const t = actions.position();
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
    actions.pause(); // typing the meaning needs quiet
    setWordDraft(captureDraft());
  };

  const addBookmark = async () => {
    const t = actions.position();
    const created = await marks.add(t);
    if (created) {
      setFocusBookmarkId(created.id);
      show(`🔖 ${formatPreciseTime(created.timeSec)}`);
    }
  };

  const jumpBookmark = (direction: -1 | 1) => {
    const t = actions.position();
    // Going back skips a bookmark we are just past, so repeated presses keep moving.
    const target =
      direction < 0
        ? [...bookmarkTimes].reverse().find((b) => b < t - 0.5)
        : bookmarkTimes.find((b) => b > t + 0.05);
    if (target === undefined) return;
    actions.seekTo(target);
    show(`🔖 ${formatPreciseTime(target)}`);
  };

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
    onCtrlTap: () => {
      if (mode !== "dictation") return back(CTRL_REWIND_SEC);
      if (actions.replayDictation()) show("↺ Nghe lại");
    },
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
          show(waveformZoomLabel(next));
          return true;
        }
        case "t":
        case "T":
          if (mode === "dictation") return false;
          if (!lines.some((l) => l.startSec !== null)) return false;
          setAutoPause((v) => !v);
          show(autoPause ? "Tắt tự dừng" : "Tự dừng sau mỗi câu");
          return true;
        case "p":
        case "P":
          if (mode === "dictation") actions.replayDictation();
          else replayLine();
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

  return (
    // Phone: player, transcript, then the tools. Wide screen: the transcript in a column of its
    // own beside them, staying on screen while the tools scroll by.
    <div className={`grid grid-cols-1 gap-5 lg:gap-6 ${collapsed ? "mx-auto w-full max-w-3xl" : "lg:grid-cols-2 lg:grid-rows-[auto_1fr]"}`}>
      <audio ref={audioRef} src={source?.url} preload="metadata" />

      <Card as="article" padding="lg" className="flex flex-col gap-5 lg:col-start-1">
        {header}

        {error && <Notice>{error}</Notice>}

        <div className="relative flex flex-col gap-4">
          <PlayerFlash flash={flash} />

          <WaveformSection
            waveform={waveform}
            zoom={zoom}
            onZoom={setZoom}
            duration={duration}
            currentTime={currentTime}
            loop={loop}
            bookmarkTimes={bookmarkTimes}
            onSeek={actions.seekTo}
          />

          <ProgressBar
            currentTime={currentTime}
            duration={duration}
            loopA={loop.a}
            loopB={loop.b}
            loopEnabled={loop.enabled}
            bookmarkTimes={bookmarkTimes}
            onSeek={actions.seekTo}
          />

          <TransportControls
            playing={playing}
            dictating={mode === "dictation"}
            onTogglePlay={actions.togglePlay}
            onBack={back}
            onForward={forward}
          />
        </div>
      </Card>

      <TranscriptPanel
        mode={mode}
        onModeChange={(next) => {
          if (next === "dictation" && mode !== next) actions.pause();
          setMode(next);
        }}
        buffer={canPractise ? buffer : null}
        source={source}
        collapsed={collapsed}
        onToggleTranscript={toggleTranscript}
        onEditTranscript={() => {
          actions.pause();
          onEditTranscript({ positionSec: actions.position(), playbackRate: rate });
        }}
        className={collapsed ? "" : "lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-2rem)] lg:self-start"}
        trackId={trackId}
        transcript={transcript}
        lines={lines}
        wordTimes={wordTimes}
        waveform={waveform}
        currentTime={currentTime}
        autoPause={autoPause}
        onToggleAutoPause={() => setAutoPause((v) => !v)}
        seekTo={actions.seekTo}
        playRange={actions.playRange}
        dictation={actions}
        audioRef={audioRef}
        loop={loop}
      />

      <div className="flex min-w-0 flex-col gap-5 lg:col-start-1">
        <TrackWordsPanel
          trackId={trackId}
          trackTitle={trackTitle}
          draft={wordDraft}
          captureDraft={captureDraft}
          onDraft={setWordDraft}
          playRange={actions.playRange}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <SpeedPanel rate={rate} onRate={actions.setRate} />
          <VolumePanel volume={volume} muted={muted} onToggleMute={actions.toggleMute} onVolume={actions.setVolume} />
          <LoopPanel
            loop={loop}
            onMarkA={actions.markA}
            onMarkB={actions.markB}
            onToggleLoop={actions.toggleLoop}
            onClear={actions.clearLoop}
            onRepeat={actions.setRepeat}
            className="sm:col-span-2"
          />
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
    </div>
  );
}
