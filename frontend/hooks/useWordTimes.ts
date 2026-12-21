"use client";

import { useEffect, useState } from "react";
import { getWordTimes, type WordTimes } from "@/lib/api";
import type { TranscriptState } from "./useListenData";

/**
 * Undefined while loading, null on failure. Dictation needs a stable set of cuts before it plays.
 */
export function useWordTimes(trackId: number, transcript: TranscriptState): WordTimes | null | undefined {
  const [times, setTimes] = useState<WordTimes | null>();
  const ready = transcript.status === "ready";

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    getWordTimes(trackId).then(
      (t) => !cancelled && setTimes(t),
      () => !cancelled && setTimes(null),
    );
    return () => {
      cancelled = true;
    };
  }, [trackId, ready]);

  return times;
}
