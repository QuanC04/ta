"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioSrc, type Card } from "@/lib/api";

type ClipCard = Pick<Card, "id" | "trackId" | "clipStartSec" | "clipEndSec" | "audioUrl">;

export function hasClip(card: ClipCard): card is ClipCard & { trackId: number; clipStartSec: number } {
  return card.trackId !== null && card.clipStartSec !== null;
}

/** Longest clip played when the card has no end time. */
const DEFAULT_CLIP_SEC = 6;

/**
 * Plays the sentence a card was saved from: one clip at a time, from its start to its end,
 * with its own audio element so it never moves the main player.
 */
export function useClipPlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);

  const stop = useCallback(() => {
    const el = audio.current;
    if (el) {
      el.pause();
      el.ontimeupdate = null;
      el.onloadedmetadata = null;
    }
    setPlayingId(null);
  }, []);

  useEffect(() => () => audio.current?.pause(), []);

  const play = useCallback(
    (card: ClipCard) => {
      if (!hasClip(card)) return;
      stop();
      audio.current ??= new Audio();
      const el = audio.current;
      const start = card.clipStartSec;
      const end = card.clipEndSec ?? start + DEFAULT_CLIP_SEC;
      // The card's signed link; an older backend sends none and plays the bare route.
      const src = audioSrc({ audioUrl: card.audioUrl ?? `/tracks/${card.trackId}/audio` });

      const begin = () => {
        el.currentTime = start;
        el.ontimeupdate = () => el.currentTime >= end && stop();
        el.onended = stop;
        void el.play().then(
          () => setPlayingId(card.id),
          () => setPlayingId(null),
        );
      };
      if (el.src === src && el.readyState >= 1) {
        begin();
      } else {
        el.src = src;
        el.onloadedmetadata = () => {
          el.onloadedmetadata = null;
          begin();
        };
      }
    },
    [stop],
  );

  const toggle = useCallback(
    (card: ClipCard) => (playingId === card.id ? stop() : play(card)),
    [playingId, play, stop],
  );

  return { playingId, play, toggle, stop };
}
