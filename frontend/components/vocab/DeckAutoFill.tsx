"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, type Card, lookupWord, updateCard } from "@/lib/api";
import { DECK_FILL_GAP_MS, isLookupWord, lacksLookupFields, missingFromLookup } from "@/lib/vocab";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";

interface DeckAutoFillProps {
  cards: Card[];
  onChanged: (card: Card) => void;
}

interface Progress {
  done: number;
  total: number;
  filled: number;
  missing: number;
  failed: number;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

function summary(p: Progress, stopped: boolean): string {
  const parts = [`Đã điền thêm cho ${p.filled}/${p.total} thẻ`];
  if (p.missing > 0) parts.push(`${p.missing} thẻ từ điển không có`);
  if (p.failed > 0) parts.push(`${p.failed} thẻ lỗi`);
  return `${stopped ? "Đã dừng. " : ""}${parts.join(" · ")}.`;
}

/**
 * Looks up, one by one, the cards that still have empty fields, and fills only those
 * fields: what the user wrote is never replaced.
 */
export function DeckAutoFill({ cards, onChanged }: DeckAutoFillProps) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  /** Cards already looked up here: the dictionary has nothing more for them. */
  const [tried, setTried] = useState<ReadonlySet<number>>(new Set());
  const controller = useRef<AbortController | null>(null);
  const todo = cards.filter((c) => !tried.has(c.id) && lacksLookupFields(c) && isLookupWord(c.word));

  useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    const c = new AbortController();
    controller.current = c;
    const queue = [...todo];
    const p: Progress = { done: 0, total: queue.length, filled: 0, missing: 0, failed: 0 };
    setRunning(true);
    setResult(null);
    setProgress({ ...p });
    for (const [i, card] of queue.entries()) {
      if (c.signal.aborted) break;
      if (i > 0) await wait(DECK_FILL_GAP_MS, c.signal);
      if (c.signal.aborted) break;
      try {
        // The card's example is usually the sentence the word came from.
        const info = await lookupWord(card.word, card.example, c.signal);
        const changes = missingFromLookup(card, info);
        if (Object.keys(changes).length > 0) {
          onChanged(await updateCard(card.id, changes));
          p.filled++;
        }
      } catch (e) {
        if (c.signal.aborted) break;
        if (e instanceof ApiError && e.status === 404) p.missing++;
        else p.failed++;
      }
      p.done++;
      setProgress({ ...p });
      setTried((set) => new Set(set).add(card.id));
    }
    setRunning(false);
    setResult(summary(p, c.signal.aborted));
  };

  if (!running && todo.length === 0 && !result) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {running && progress ? (
        <>
          <span className="text-ink-muted" aria-live="polite">
            Đang điền {Math.min(progress.done + 1, progress.total)}/{progress.total}…
          </span>
          <Button variant="ghost" size="xs" onClick={() => controller.current?.abort()}>
            Dừng
          </Button>
        </>
      ) : (
        todo.length > 0 && (
          <Button
            size="sm"
            onClick={run}
            title="Tra từ điển cho các thẻ còn thiếu phiên âm, từ loại, nghĩa, ví dụ hoặc từ đồng nghĩa; chỉ điền ô trống"
          >
            Điền từ điển cho {todo.length} thẻ thiếu
          </Button>
        )
      )}
      {result && !running && (
        <Notice tone="accent" className="w-full">
          {result}
        </Notice>
      )}
    </div>
  );
}
