"use client";

import { useEffect, useState } from "react";
import { ApiError, searchTranscripts, type TranscriptMatch } from "@/lib/api";
import { TRANSCRIPT_SEARCH_DELAY_MS, TRANSCRIPT_SEARCH_MIN } from "@/lib/search";

export interface TranscriptSearch {
  /** The query these results are for; null before any search. */
  query: string | null;
  matches: TranscriptMatch[];
  error: string | null;
}

const IDLE: TranscriptSearch = { query: null, matches: [], error: null };

/** Transcript lines containing `query`, asked a moment after the last key; older answers are dropped. */
export function useTranscriptSearch(query: string): TranscriptSearch & { loading: boolean } {
  const text = query.trim();
  const [result, setResult] = useState<TranscriptSearch>(IDLE);

  useEffect(() => {
    if (text.length < TRANSCRIPT_SEARCH_MIN) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      searchTranscripts(text, abort.signal).then(
        (matches) => !abort.signal.aborted && setResult({ query: text, matches, error: null }),
        (e: unknown) =>
          !abort.signal.aborted &&
          setResult({ query: text, matches: [], error: e instanceof ApiError ? e.message : "Không tìm được." }),
      );
    }, TRANSCRIPT_SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [text]);

  if (text.length < TRANSCRIPT_SEARCH_MIN) return { ...IDLE, loading: false };
  return { ...result, loading: result.query !== text };
}
