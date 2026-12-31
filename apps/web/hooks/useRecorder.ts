"use client";

import { useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "starting" | "recording" | "denied" | "unsupported";

/**
 * Records the microphone with MediaRecorder. Recordings stay in the browser (object URLs)
 * and are freed when the component unmounts.
 */
export function useRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const stopTimer = useRef<number | undefined>(undefined);
  const urls = useRef<string[]>([]);

  useEffect(
    () => () => {
      window.clearTimeout(stopTimer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  /** Starts recording; resolves with the recording's URL once it stops (or null). */
  const record = async (maxSec: number): Promise<string | null> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("unsupported");
      return null;
    }
    setStatus("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setStatus("denied");
      return null;
    }
    return new Promise((resolve) => {
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      recorder.current = rec;
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      rec.onstop = () => {
        window.clearTimeout(stopTimer.current);
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setStatus("idle");
        if (chunks.length === 0) return resolve(null);
        const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
        urls.current.push(url);
        resolve(url);
      };
      rec.start();
      setStatus("recording");
      stopTimer.current = window.setTimeout(() => rec.state !== "inactive" && rec.stop(), maxSec * 1000);
    });
  };

  const stop = () => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };

  return { status, record, stop };
}
