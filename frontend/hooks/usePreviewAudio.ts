"use client";

import { useEffect, useRef, useState } from "react";
import { audioSrc, type Track } from "@/lib/api";
import { PREVIEW_SEC } from "@/lib/transcript";

/** Plays the first seconds of one track at a time; playing another stops the first. */
export function usePreviewAudio() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [playingId, setPlayingId] = useState<number | null>(null);

  const stop = () => {
    window.clearTimeout(timer.current);
    audio.current?.pause();
    setPlayingId(null);
  };

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    audio.current?.pause();
  }, []);

  const toggle = (track: Track) => {
    if (playingId === track.id) return stop();
    stop();
    audio.current ??= new Audio();
    const el = audio.current;
    el.src = audioSrc(track);
    el.currentTime = 0;
    el.onended = stop;
    void el.play().then(
      () => {
        setPlayingId(track.id);
        timer.current = window.setTimeout(stop, PREVIEW_SEC * 1000);
      },
      () => setPlayingId(null),
    );
  };

  return { playingId, toggle, stop };
}
