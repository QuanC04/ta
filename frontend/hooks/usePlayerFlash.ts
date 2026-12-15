"use client";

import { useCallback, useEffect, useState } from "react";
import { PLAYER_FLASH_MS } from "@/lib/shortcuts";

export interface PlayerFlash {
  text: string;
  /** New for every flash, so the same text twice still replays the animation. */
  id: number;
}

/** A short message over the player ("⟲ 2s", "A", "1x") that goes away by itself. */
export function usePlayerFlash() {
  const [flash, setFlash] = useState<PlayerFlash | null>(null);
  const show = useCallback((text: string) => setFlash({ text, id: Date.now() }), []);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), PLAYER_FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  return { flash, show };
}
