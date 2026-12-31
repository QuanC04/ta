"use client";

import { useEffect, useRef, useState } from "react";
import { ALIGN_SECONDS_PER_AUDIO_SECOND } from "@/lib/align";
import { ApiError, getAlignmentStatus } from "@/lib/api";

export type WhisperJobStatus = "idle" | "running" | "done" | "error";

/**
 * One request that makes Whisper listen to a track (sync a transcript, or write one): counts
 * the seconds while it listens, cancels the request (and Whisper) on Hủy or when the page
 * closes. `onDone` gets the job's result, as the page is when it arrives, and returns the
 * message to show.
 */
export function useWhisperJob<T>(onDone: (result: T) => string) {
  const [status, setStatus] = useState<WhisperJobStatus>("idle");
  const [message, setMessage] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  /** null while unknown (backend not reached yet): the button stays usable. */
  const [installed, setInstalled] = useState<boolean | null>(null);
  /** The backend's speed, for "thường khoảng …"; null while unknown. */
  const [secondsPerAudioSecond, setSecondsPerAudioSecond] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    let alive = true;
    getAlignmentStatus().then(
      (s) => {
        if (!alive) return;
        setInstalled(s.installed);
        setSecondsPerAudioSecond(s.secondsPerAudioSecond ?? ALIGN_SECONDS_PER_AUDIO_SECOND);
      },
      () => undefined,
    );
    return () => {
      alive = false;
      controller.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (status !== "running") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const run = (job: (signal: AbortSignal) => Promise<T>) => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    const t = Date.now();
    setStartedAt(t);
    setNow(t);
    setStatus("running");
    setMessage("");
    job(c.signal).then(
      (result) => {
        if (c.signal.aborted) return;
        setStatus("done");
        setMessage(onDoneRef.current(result));
      },
      (e: unknown) => {
        if (c.signal.aborted) return;
        if (e instanceof ApiError && e.status === 503) setInstalled(false);
        setStatus("error");
        setMessage(e instanceof Error ? e.message : "Whisper không chạy được.");
      },
    );
  };

  /** Stops waiting (the backend stops Whisper when the request goes away) and shows `text`. */
  const cancel = (text: string) => {
    controller.current?.abort();
    controller.current = null;
    setStatus("idle");
    setMessage(text);
  };

  return {
    status,
    message,
    installed,
    secondsPerAudioSecond,
    elapsedSec: Math.max(0, Math.floor((now - startedAt) / 1000)),
    run,
    cancel,
  };
}
