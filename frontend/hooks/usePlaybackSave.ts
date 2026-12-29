"use client";

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";

export interface PlaybackSnapshot {
  positionSec: number;
  playbackRate: number;
}

/** Saved this often while playing. */
const SAVE_EVERY_MS = 5000;

/**
 * Hands the position and speed to `onSave` every few seconds while playing, on pause, when the
 * speed changes, and when the page is hidden or left (then with `keepalive`, so the request
 * outlives the page). A snapshot that barely moved since the last one is not sent again.
 */
export function usePlaybackSave(
  audioRef: RefObject<HTMLAudioElement | null>,
  position: () => number,
  playing: boolean,
  rate: number,
  onSave: ((snapshot: PlaybackSnapshot, keepalive: boolean) => void) | undefined,
) {
  const onSaveRef = useRef(onSave);
  const lastSaved = useRef<PlaybackSnapshot | null>(null);
  useEffect(() => {
    onSaveRef.current = onSave;
  });

  const save = useCallback(
    (keepalive = false) => {
      const audio = audioRef.current;
      if (!audio || !onSaveRef.current || !Number.isFinite(audio.duration)) return;
      const snapshot = { positionSec: position(), playbackRate: audio.playbackRate };
      const prev = lastSaved.current;
      if (prev && Math.abs(prev.positionSec - snapshot.positionSec) < 0.5 && prev.playbackRate === snapshot.playbackRate) {
        return;
      }
      lastSaved.current = snapshot;
      onSaveRef.current(snapshot, keepalive);
    },
    [audioRef, position],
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

  // Save before React detaches the full player and releases any in-memory clip.
  useLayoutEffect(() => {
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
}
