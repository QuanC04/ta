"use client";

import { useEffect, useState } from "react";
import type { Track } from "@/lib/api";
import { canBufferDictation, decodeDictation } from "@/lib/dictation-audio";
import { openTrackAudio, type TrackAudio } from "@/lib/track-audio";

/** AudioPlayer is keyed by track id. Its object URLs and buffers live only for this visit. */
export function useTrackAudio({ id, sizeBytes, createdAt, audioUrl }: Track) {
  const [source, setSource] = useState<TrackAudio>();
  useEffect(() => {
    const abort = new AbortController();
    openTrackAudio({ id, sizeBytes, createdAt, audioUrl }, abort.signal)
      .then((file) => { if (!abort.signal.aborted) setSource(file); })
      .catch((error) => { if (!abort.signal.aborted) console.error(error); });
    return () => abort.abort();
  }, [id, sizeBytes, createdAt, audioUrl]);
  return source;
}

/** undefined while preparing, null for native streaming, otherwise the reusable mono buffer. */
export function useDictationBuffer(active: boolean, source: TrackAudio | undefined, duration: number, bytes: number) {
  const [buffer, setBuffer] = useState<AudioBuffer | null>();
  const eligible = canBufferDictation(duration, bytes);
  useEffect(() => {
    if (!active || !source || !eligible || buffer !== undefined) return;
    if (typeof OfflineAudioContext === "undefined") return;
    const abort = new AbortController();
    source.load()
      .then((file) => {
        abort.signal.throwIfAborted();
        return decodeDictation(file, abort.signal);
      })
      .then((decoded) => { if (!abort.signal.aborted) setBuffer(decoded); })
      .catch(() => { if (!abort.signal.aborted) setBuffer(null); });
    return () => abort.abort();
  }, [active, source, eligible, buffer]);
  return eligible && typeof OfflineAudioContext !== "undefined" ? buffer : null;
}
