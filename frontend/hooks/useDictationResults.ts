"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { ApiError, getTrackDictation, recordDictation, type TrackDictation } from "@/lib/api";
import { withAttempt } from "@/lib/dictation";

/**
 * A track's dictation results, line by line, and `record` to save one more typed line.
 * Null until loaded (or when they could not be: dictation still works, unsaved).
 */
export function useDictationResults(trackId: number) {
  const [results, setResults] = useState<TrackDictation | null>(null);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    getTrackDictation(trackId)
      .then((r) => !cancelled && setResults(r))
      .catch(() => {
        // Not shown: dictation works without them, and the next save says what is wrong.
      });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const record = useCallback(
    (position: number, score: number) => {
      setResults((r) => (r ? withAttempt(r, position, score) : r));
      recordDictation(trackId, position, score).catch((e: unknown) =>
        toast.error(e instanceof ApiError ? `Chưa lưu được kết quả câu này: ${e.message}` : "Chưa lưu được kết quả."),
      );
    },
    [trackId, toast],
  );

  return { results, record };
}
