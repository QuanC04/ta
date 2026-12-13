"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, lookupWord, type WordInfo } from "@/lib/api";
import { isLookupWord, normalizeWord, WORD_LOOKUP_DELAY_MS } from "@/lib/vocab";

export type LookupStatus = "idle" | "loading" | "found" | "missing" | "error";

interface LookupState {
  /** The word (lower case) this state is about. */
  key: string;
  status: Exclude<LookupStatus, "idle">;
  info: WordInfo | null;
  message: string;
}

interface Options {
  /** Look the word up by itself, a moment after the user stops typing. */
  auto: boolean;
  /** The sentence the word came from, to pick the meaning used there. */
  context?: string;
  /** Looked up at once, without waiting: the word the form opened with. */
  immediateWord?: string;
  /** Called with each answer that is still about the current word. */
  onFound: (info: WordInfo) => void;
}

/** Looks a card's word up in the dictionary (GET /dictionary), cancelling stale requests. */
export function useWordLookup(word: string, { auto, context = "", immediateWord, onFound }: Options) {
  const [state, setState] = useState<LookupState | null>(null);
  const controller = useRef<AbortController | null>(null);
  const onFoundRef = useRef(onFound);
  const clean = normalizeWord(word);
  const key = clean.toLowerCase();
  const currentKey = useRef(key);

  useEffect(() => {
    onFoundRef.current = onFound;
    currentKey.current = key;
  });

  const run = useCallback((target: string, sentence: string) => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    const k = target.toLowerCase();
    setState({ key: k, status: "loading", info: null, message: "" });
    lookupWord(target, sentence, c.signal).then(
      (info) => {
        if (c.signal.aborted) return;
        setState({ key: k, status: "found", info, message: "" });
        if (currentKey.current === k) onFoundRef.current(info);
      },
      (e: unknown) => {
        if (c.signal.aborted) return;
        const missing = e instanceof ApiError && e.status === 404;
        setState({
          key: k,
          status: missing ? "missing" : "error",
          info: null,
          message: e instanceof Error ? e.message : "Không tra được từ này.",
        });
      },
    );
  }, []);

  useEffect(() => {
    if (!auto || !isLookupWord(clean)) return;
    const delay = immediateWord !== undefined && clean === normalizeWord(immediateWord) ? 0 : WORD_LOOKUP_DELAY_MS;
    const timer = window.setTimeout(() => run(clean, context), delay);
    return () => window.clearTimeout(timer);
  }, [auto, clean, context, immediateWord, run]);

  useEffect(() => () => controller.current?.abort(), []);

  // An answer about another spelling than the one in the box is not shown.
  const current = state?.key === key ? state : null;
  return {
    status: (current?.status ?? "idle") as LookupStatus,
    info: current?.info ?? null,
    message: current?.message ?? "",
    canLookup: isLookupWord(clean),
    lookupNow: () => {
      if (isLookupWord(clean)) run(clean, context);
    },
  };
}
