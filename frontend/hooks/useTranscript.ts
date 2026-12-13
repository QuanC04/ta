"use client";

import { useEffect, useState } from "react";
import { getTranscript, type Transcript } from "@/lib/api";

export type TranscriptState =
  | { status: "loading" }
  | { status: "none" }
  | { status: "error" }
  | { status: "ready"; transcript: Transcript };

/** The track's transcript, loaded once. */
export function useTranscript(trackId: number): TranscriptState {
  const [state, setState] = useState<TranscriptState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    getTranscript(trackId).then(
      (transcript) => {
        if (!cancelled) setState(transcript && transcript.lines.length > 0 ? { status: "ready", transcript } : { status: "none" });
      },
      () => !cancelled && setState({ status: "error" }),
    );
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  return state;
}
