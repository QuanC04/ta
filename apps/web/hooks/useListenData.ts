"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError, getTrack, getTranscript, type Transcript } from "@/lib/api";

const LOAD_TIMEOUT_MS = 15_000;

export type TranscriptState =
  | { status: "loading" }
  | { status: "none" }
  | { status: "error" }
  | { status: "ready"; transcript: Transcript };

/** Bound the whole read, including retries while the server wakes and reading the body. */
function useTrackResource<T>(id: number, load: (id: number, signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      controller.abort();
      setError("Máy chủ phản hồi quá lâu. Hãy thử lại.");
    }, LOAD_TIMEOUT_MS);
    load(id, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setError(null);
        setData(value);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof ApiError ? e.message : "Không tải được dữ liệu.");
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [id, load, attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };
  return { data, setData, error, retry };
}

/** The player and editor share one pair of reads for the lifetime of a keyed ListenView. */
export function useListenData(trackId: number) {
  const track = useTrackResource(trackId, getTrack);
  const transcript = useTrackResource(trackId, getTranscript);
  const { data, error } = transcript;
  const playerTranscript = useMemo<TranscriptState>(() => {
    if (error) return { status: "error" };
    if (data === undefined) return { status: "loading" };
    return data?.lines.length ? { status: "ready", transcript: data } : { status: "none" };
  }, [data, error]);
  return { track, transcript, playerTranscript };
}
