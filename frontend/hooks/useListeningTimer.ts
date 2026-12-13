"use client";

import { useEffect, useRef } from "react";
import { recordListening } from "@/lib/api";

/** Seconds of playback collected before they are sent to the backend. */
const FLUSH_EVERY_SEC = 30;

/**
 * Counts the seconds the track actually plays (not paused, tab visible) and sends them
 * for the daily stats: every 30 s, on pause, and when the page closes.
 */
export function useListeningTimer(trackId: number, playing: boolean) {
  const pending = useRef(0);

  useEffect(() => {
    const flush = (keepalive: boolean) => {
      const seconds = Math.floor(pending.current);
      if (seconds < 1) return;
      pending.current -= seconds;
      recordListening(trackId, seconds, keepalive).catch(() => {
        pending.current += seconds; // try again with the next flush
      });
    };

    let last = performance.now();
    const timer = playing
      ? window.setInterval(() => {
          const now = performance.now();
          if (document.visibilityState === "visible") pending.current += (now - last) / 1000;
          last = now;
          if (pending.current >= FLUSH_EVERY_SEC) flush(false);
        }, 1000)
      : undefined;

    const onHide = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    const onPageHide = () => flush(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flush(!playing); // paused (or leaving the page): send what was collected
    };
  }, [trackId, playing]);
}
