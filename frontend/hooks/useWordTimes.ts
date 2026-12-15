"use client";

import { useEffect, useState } from "react";
import { getWordTimes, type WordTimes } from "@/lib/api";
import type { TranscriptState } from "./useTranscript";

/**
 * When each word of the track's transcript is said, loaded once the transcript is. null until
 * then, and when it cannot be loaded: the playing line still lights up, only not word by word.
 */
export function useWordTimes(trackId: number, transcript: TranscriptState): WordTimes | null {
  const [times, setTimes] = useState<WordTimes | null>(null);
  const ready = transcript.status === "ready";

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    getWordTimes(trackId).then(
      (t) => !cancelled && setTimes(t),
      () => {}, // optional: the player already reports a backend that cannot be reached
    );
    return () => {
      cancelled = true;
    };
  }, [trackId, ready]);

  return times;
}
