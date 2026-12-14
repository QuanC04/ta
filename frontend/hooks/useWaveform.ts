"use client";

import { useEffect, useState } from "react";
import { audioFetchUrl, getWaveform, saveWaveform } from "@/lib/api";
import {
  computePeaks,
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
export function useWaveform(trackId: number): WaveformState {
  const [state, setState] = useState<WaveformState>({ status: "loading" });

  useEffect(() => {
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
        const peaks = await computePeaks(await audioFetchUrl(trackId), abort.signal);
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
  }, [trackId]);

  return state;
}
