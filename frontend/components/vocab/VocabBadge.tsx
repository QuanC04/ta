"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listDecks } from "@/lib/api";
import { waitingLabel } from "@/lib/vocab";

/** Home page link to the flashcards, with how many cards wait today. */
export function VocabBadge() {
  const [waiting, setWaiting] = useState<{ due: number; fresh: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDecks().then(
      (decks) =>
        !cancelled &&
        setWaiting({
          due: decks.reduce((sum, d) => sum + d.dueCount, 0),
          fresh: decks.reduce((sum, d) => sum + d.newCount, 0),
        }),
      () => {}, // the library shows connection errors already
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Link
      href="/vocab"
      className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm hover:border-indigo-400 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span>Từ vựng</span>
      {waiting && waiting.due + waiting.fresh > 0 && (
        <span className="text-indigo-600 dark:text-indigo-400">
          · {waitingLabel(waiting.due, waiting.fresh)}
        </span>
      )}
    </Link>
  );
}
