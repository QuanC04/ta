"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { listDecks } from "@/lib/api";

export interface ReviewWaiting {
  due: number;
  fresh: number;
  cards: number;
}

/**
 * Cards waiting for review today, summed over all decks. Read again on every page change, so
 * the count drops after a review session.
 */
export function useReviewWaiting(): ReviewWaiting | null {
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<ReviewWaiting | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDecks().then(
      (decks) =>
        !cancelled &&
        setWaiting({
          due: decks.reduce((sum, d) => sum + d.dueCount, 0),
          fresh: decks.reduce((sum, d) => sum + d.newCount, 0),
          cards: decks.reduce((sum, d) => sum + d.cardCount, 0),
        }),
      () => {}, // pages show connection errors; the tabs stay quiet
    );
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return waiting;
}
