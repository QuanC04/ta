"use client";

import { useEffect, useState } from "react";
import { downloadAudio, getWaveform, saveWaveform } from "@/lib/api";
import { MAX_DICTATION_BYTES } from "@/lib/dictation-audio";
import type { TrackAudio } from "@/lib/track-audio";
import {
  computePeaks,
  MAX_DECODE_BYTES,
  peaksFromBase64,
  peaksToBase64,
  POINTS_PER_SEC,
  WaveformTooLargeError,
} from "@/lib/waveform";

export type WaveformState =
  | { status: "loading" | "computing" }
  | { status: "ready"; peaks: Uint8Array; pointsPerSec: number }
  | { status: "unavailable"; reason: string };

/** Loads the stored waveform of a track, or computes it once in the browser and stores it. */
export function useWaveform(trackId: number, sizeBytes: number, source: TrackAudio | undefined): WaveformState {
  const [state, setState] = useState<WaveformState>({ status: "loading" });

  useEffect(() => {
    if (!source) return;
    const abort = new AbortController();
    const set = (next: WaveformState) => !abort.signal.aborted && setState(next);

    (async () => {
      try {
        const stored = await getWaveform(trackId);
        if (stored) {
          set({ status: "ready", peaks: peaksFromBase64(stored.peaks), pointsPerSec: stored.pointsPerSec });
          return;
        }
        set({ status: "computing" });
        if (abort.signal.aborted) return;
        if (sizeBytes > MAX_DECODE_BYTES) throw new WaveformTooLargeError();
        const file = sizeBytes <= MAX_DICTATION_BYTES
          ? await source.load()
          : await downloadAudio(trackId, MAX_DECODE_BYTES, abort.signal);
        abort.signal.throwIfAborted();
        const peaks = await computePeaks(file, abort.signal);
        set({ status: "ready", peaks, pointsPerSec: POINTS_PER_SEC });
        // Best effort: if saving fails, it is simply computed again next time.
        saveWaveform(trackId, { pointsPerSec: POINTS_PER_SEC, peaks: peaksToBase64(peaks) }).catch(() => {});
      } catch (error) {
        if (abort.signal.aborted) return;
        set({
          status: "unavailable",
          reason:
            error instanceof WaveformTooLargeError
              ? "File quá lớn để vẽ dạng sóng."
              : "Không tạo được dạng sóng cho file này.",
        });
      }
    })();

    return () => abort.abort();
  }, [trackId, sizeBytes, source]);

  return state;
}
