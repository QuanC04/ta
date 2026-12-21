"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RATE_MAX, RATE_MIN } from "@/lib/shortcuts";

export interface LoopState {
  a: number | null;
  b: number | null;
  enabled: boolean;
  /** How many times to play the A-B segment; Infinity loops forever. */
  repeat: number;
  /** Times the segment has been played in the current run (1-based while looping). */
  played: number;
}

export interface AudioPlayerOptions {
  initialPosition?: number;
  initialRate?: number;
  /** Start playing once loaded (a link to one line; the click that followed it allows sound). */
  autoPlay?: boolean;
  onDuration?: (duration: number) => void;
}

export interface DictationRange {
  start: number;
  end: number;
  onManualPlayback: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const roundRate = (rate: number) => Math.round(clamp(rate, RATE_MIN, RATE_MAX) * 100) / 100;

const EMPTY_LOOP: LoopState = { a: null, b: null, enabled: false, repeat: Infinity, played: 1 };

/**
 * Wraps an <audio> element: playback, precise seeking, speed, volume and A-B looping.
 * Render `<audio ref={audioRef} src=... />` and drive it with the returned actions.
 */
export function useAudioPlayer({
  initialPosition = 0,
  initialRate = 1,
  autoPlay = false,
  onDuration,
}: AudioPlayerOptions = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialPosition);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(roundRate(initialRate));
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState<LoopState>(EMPTY_LOOP);
  const [error, setError] = useState<string | null>(null);

  const loopRef = useRef(loop);
  /** When set, playback pauses on reaching this time (one line, auto-pause per line). */
  const pauseAtRef = useRef<number | null>(null);
  // Unlike a one-shot clip, the selected exercise survives a pause, rewind or replay.
  const dictationRef = useRef<DictationRange | null>(null);
  const initial = useRef({ position: initialPosition, rate: roundRate(initialRate), autoPlay, onDuration });

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  /**
   * A-B jump and planned pause. Called every frame while playing (precise) and on every
   * timeupdate: browsers barely run animation frames in a background tab, but timeupdate
   * keeps firing ~4 times a second, so a loop or a pause still happens there.
   */
  const checkStops = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.paused) return;
    const { a, b, enabled, repeat, played } = loopRef.current;
    const exercise = dictationRef.current;
    if (!exercise && enabled && a !== null && b !== null && audio.currentTime >= b) {
      if (played < repeat) {
        audio.currentTime = a;
        setLoop((l) => ({ ...l, played: l.played + 1 }));
      } else {
        setLoop((l) => ({ ...l, enabled: false, played: 1 })); // done: play on past B
      }
    }
    // A vocabulary preview can temporarily play outside the selected exercise.
    const pauseAt = pauseAtRef.current ?? exercise?.end ?? null;
    if (pauseAt !== null && audio.currentTime >= pauseAt) {
      pauseAtRef.current = null;
      audio.pause();
    }
  }, []);

  // Wire the element's events once.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Some MP3s report their duration only after loadedmetadata (via durationchange),
    // so both events land here; the saved position and speed are applied once.
    let applied = false;
    const onLoaded = () => {
      const d = audio.duration;
      if (!Number.isFinite(d) || d <= 0) return;
      setDuration(d);
      if (applied) return;
      applied = true;
      const start = dictationRef.current?.start ?? initial.current.position;
      if (start > 0 && start < d - 1) audio.currentTime = start;
      audio.playbackRate = initial.current.rate;
      audio.preservesPitch = true; // slower speech, same voice
      setCurrentTime(audio.currentTime);
      initial.current.onDuration?.(d);
      // Refused without a recent click (a link opened in a new tab): it then waits for Play.
      if (initial.current.autoPlay) audio.play().catch(() => {});
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      checkStops();
      setCurrentTime(audio.currentTime);
    };
    const onRate = () => setRateState(roundRate(audio.playbackRate));
    const onVolume = () => {
      setVolumeState(audio.volume);
      setMuted(audio.muted);
    };
    const onError = () => setError("Không tải được file âm thanh.");

    if (audio.readyState >= 1) onLoaded();
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("durationchange", onLoaded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onPause);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("seeked", onTime);
    audio.addEventListener("ratechange", onRate);
    audio.addEventListener("volumechange", onVolume);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("durationchange", onLoaded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onPause);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("seeked", onTime);
      audio.removeEventListener("ratechange", onRate);
      audio.removeEventListener("volumechange", onVolume);
      audio.removeEventListener("error", onError);
    };
  }, [checkStops]);

  // While playing, check every frame: smooth time display and an A-B jump that lands on time
  // (timeupdate alone fires only ~4 times a second).
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        checkStops();
        setCurrentTime((t) => (Math.abs(t - audio.currentTime) > 0.03 ? audio.currentTime : t));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, checkStops]);

  const play = useCallback(() => {
    audioRef.current?.play().catch((e: unknown) => {
      // Switching exercises or pausing during a pending play() cancels it normally.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError("Trình duyệt chặn phát âm thanh, hãy bấm nút Phát.");
    });
  }, []);

  const seekAudio = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) ? audio.duration : time;
    audio.currentTime = clamp(time, 0, max);
    setCurrentTime(audio.currentTime);
  }, []);

  const seekTo = useCallback((time: number) => {
    const exercise = dictationRef.current;
    if (exercise) {
      exercise.onManualPlayback();
      pauseAtRef.current = null;
      time = clamp(time, exercise.start, exercise.end);
      if (time === exercise.end) audioRef.current?.pause();
    }
    seekAudio(time);
  }, [seekAudio]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const exercise = dictationRef.current;
    exercise?.onManualPlayback();
    if (!audio.paused) return audio.pause();
    if (exercise && pauseAtRef.current === null &&
        (audio.ended || audio.currentTime < exercise.start || audio.currentTime >= exercise.end)) {
      seekAudio(exercise.start);
    }
    play();
  }, [play, seekAudio]);

  const selectDictation = useCallback((exercise: DictationRange | null) => {
    const audio = audioRef.current;
    dictationRef.current = exercise;
    pauseAtRef.current = null;
    if (exercise) {
      seekAudio(exercise.start);
      play();
    } else {
      audio?.pause();
    }
    return () => {
      dictationRef.current = null;
      pauseAtRef.current = null;
      audio?.pause();
    };
  }, [play, seekAudio]);

  const replayDictation = useCallback(() => {
    const exercise = dictationRef.current;
    if (!exercise) return false;
    seekTo(exercise.start);
    play();
    return true;
  }, [play, seekTo]);

  const seekBy = useCallback(
    (delta: number) => {
      const audio = audioRef.current;
      if (audio) seekTo(audio.currentTime + delta);
    },
    [seekTo],
  );

  const seekToFraction = useCallback(
    (fraction: number) => {
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration)) seekTo(audio.duration * fraction);
    },
    [seekTo],
  );

  const setRate = useCallback((next: number) => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = roundRate(next);
  }, []);

  const changeRate = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = roundRate(audio.playbackRate + delta);
  }, []);

  const setVolume = useCallback((next: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = clamp(next, 0, 1);
    if (audio.volume > 0) audio.muted = false;
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (audio) audio.muted = !audio.muted;
  }, []);

  const markA = useCallback(() => {
    const t = audioRef.current?.currentTime ?? 0;
    setLoop((l) => {
      const b = l.b !== null && l.b > t + 0.1 ? l.b : null;
      return { ...l, a: t, b, enabled: b !== null, played: 1 };
    });
  }, []);

  const markB = useCallback(() => {
    const t = audioRef.current?.currentTime ?? 0;
    setLoop((l) => {
      const a = l.a ?? 0;
      if (t <= a + 0.1) return l; // B must come after A
      return { ...l, a, b: t, enabled: true, played: 1 };
    });
  }, []);

  const toggleLoop = useCallback(() => {
    setLoop((l) => (l.a !== null && l.b !== null ? { ...l, enabled: !l.enabled, played: 1 } : l));
  }, []);

  const clearLoop = useCallback(() => setLoop((l) => ({ ...EMPTY_LOOP, repeat: l.repeat })), []);

  /** Pause on reaching `time` (null: no planned stop). */
  const setPauseAt = useCallback((time: number | null) => {
    pauseAtRef.current = time;
  }, []);

  /** Play from `start` and pause at `end`: one transcript line. */
  const playRange = useCallback(
    (start: number, end: number) => {
      seekAudio(start);
      pauseAtRef.current = end;
      play();
    },
    [play, seekAudio],
  );

  const setRepeat = useCallback((repeat: number) => setLoop((l) => ({ ...l, repeat, played: 1 })), []);

  return {
    audioRef,
    state: { playing, currentTime, duration, rate, volume, muted, loop, error },
    actions: {
      togglePlay,
      seekTo,
      seekBy,
      seekToFraction,
      setRate,
      changeRate,
      setVolume,
      toggleMute,
      markA,
      markB,
      toggleLoop,
      clearLoop,
      setRepeat,
      setPauseAt,
      playRange,
      selectDictation,
      replayDictation,
    },
  };
}

export type AudioPlayer = ReturnType<typeof useAudioPlayer>;
