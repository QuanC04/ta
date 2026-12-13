"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { hasClip, useClipPlayer } from "@/hooks/useClipPlayer";
import { ApiError, getReviewQueue, type Rating, type ReviewQueue, type ReviewQueueCard, reviewCard } from "@/lib/api";
import { REVIEW_SHORTCUTS } from "@/lib/shortcuts";
import { speak } from "@/lib/speech";
import { formatInterval, RATING_LABELS, RATING_ORDER, RELEARN_PREVIEW } from "@/lib/vocab";
import { SpeakButton } from "./SpeakButton";

const RATING_STYLES: Record<Rating, string> = {
  again: "border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950",
  hard: "border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-300 dark:hover:bg-amber-950",
  good: "border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950",
  easy: "border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-900 dark:text-sky-300 dark:hover:bg-sky-950",
};

const EMPTY_COUNTS: Record<Rating, number> = { again: 0, hard: 0, good: 0, easy: 0 };

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

/** The example with the word in bold (any case), so the eye finds it at once. */
function Highlighted({ text, word }: { text: string; word: string }) {
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-zinc-900 not-italic dark:text-zinc-100">
            {part}
          </strong>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function ReviewSession({ deckId }: { deckId?: number }) {
  const [meta, setMeta] = useState<Omit<ReviewQueue, "cards"> | null>(null);
  const [queue, setQueue] = useState<ReviewQueueCard[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [error, setError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [version, setVersion] = useState(0);
  const clip = useClipPlayer();
  const backHref = deckId ? `/vocab/${deckId}` : "/vocab";

  useEffect(() => {
    let cancelled = false;
    getReviewQueue(deckId).then(
      ({ cards, ...rest }) => {
        if (cancelled) return;
        setMeta(rest);
        setQueue(cards);
        setIndex(0);
        setRevealed(false);
      },
      (e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."),
    );
    return () => {
      cancelled = true;
    };
  }, [deckId, version]);

  const card = queue[index] as ReviewQueueCard | undefined;
  const reviewed = Object.values(counts).reduce((a, b) => a + b, 0);

  // Read the new word aloud when it appears, if asked to.
  const spokenFor = useRef<number | null>(null);
  useEffect(() => {
    if (!autoSpeak || !card || spokenFor.current === index) return;
    spokenFor.current = index;
    speak(card.word);
  }, [autoSpeak, card, index]);

  const reveal = useCallback(() => setRevealed(true), []);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!card || !revealed || busy) return;
      setBusy(true);
      setError(null);
      try {
        const updated = await reviewCard(card.id, rating);
        clip.stop();
        setCounts((c) => ({ ...c, [rating]: c[rating] + 1 }));
        // Forgotten: see it again at the end of this session.
        if (rating === "again") setQueue((q) => [...q, { ...updated, preview: RELEARN_PREVIEW }]);
        setIndex((i) => i + 1);
        setRevealed(false);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Không lưu được câu trả lời.");
      } finally {
        setBusy(false);
      }
    },
    [card, revealed, busy, clip],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!card || event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if ((key === " " || key === "enter") && !revealed) {
        event.preventDefault();
        reveal();
      } else if (revealed && ["1", "2", "3", "4"].includes(key)) {
        event.preventDefault();
        void rate(RATING_ORDER[Number(key) - 1]);
      } else if (key === "s") {
        speak(card.word);
      } else if (key === "e" && revealed && card.example) {
        speak(card.example);
      } else if (key === "c" && hasClip(card)) {
        clip.toggle(card);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, revealed, reveal, rate, clip]);

  if (error && !meta) {
    return <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>;
  }
  if (!meta) return <p className="text-zinc-500">Đang tải thẻ cần ôn…</p>;

  const total = queue.length;
  const header = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <Link href={backHref} className="text-indigo-600 hover:underline dark:text-indigo-400">
        ← {deckId ? "Bộ thẻ" : "Các bộ thẻ"}
      </Link>
      {total > 0 && (
        <span className="tabular-nums text-zinc-500">
          {Math.min(index, total)}/{total}
        </span>
      )}
    </div>
  );

  if (!card) {
    // Due cards beyond this batch (each "again" added one card to the queue). New cards past
    // the daily limit wait for tomorrow, so they do not count.
    const more = meta.dueCount > total - counts.again - meta.newCount;
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-6 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          {reviewed === 0 ? (
            <>
              <p className="text-lg font-semibold">Không có thẻ nào cần ôn hôm nay 🎉</p>
              {meta.newTotal > 0 && (
                <p className="text-sm text-zinc-500">
                  Còn {meta.newTotal} thẻ mới, mỗi ngày học tối đa 20 thẻ mới để không bị quá tải.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">Xong buổi ôn! Đã trả lời {reviewed} lần.</p>
              <p className="flex flex-wrap justify-center gap-3 text-sm">
                {RATING_ORDER.map((r) => (
                  <span key={r}>
                    {RATING_LABELS[r]}: <b className="tabular-nums">{counts[r]}</b>
                  </span>
                ))}
              </p>
              {more && (
                <button
                  type="button"
                  onClick={() => {
                    setCounts(EMPTY_COUNTS);
                    setVersion((v) => v + 1);
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  Ôn tiếp
                </button>
              )}
            </>
          )}
          <Link href={backHref} className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
            Về {deckId ? "bộ thẻ" : "danh sách bộ thẻ"}
          </Link>
        </section>
      </div>
    );
  }

  const isNew = card.dueDay === null && card.repetitions === 0 && card.lapses === 0;

  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div className="h-full bg-indigo-500 transition-all" style={{ width: `${(index / total) * 100}%` }} />
      </div>

      <section className="flex min-h-80 flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white px-6 py-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs text-zinc-500">
          {card.deckName}
          {isNew && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">mới</span>}
          {card.lapses > 0 && <span className="ml-2">đã quên {card.lapses} lần</span>}
        </p>
        <p className="flex items-center gap-2 text-4xl font-semibold tracking-tight">
          {card.word}
          <SpeakButton text={card.word} className="text-2xl" />
        </p>
        {hasClip(card) && (
          <button
            type="button"
            onClick={() => clip.toggle(card)}
            className="rounded-full border border-zinc-300 px-3 py-1 text-sm hover:border-indigo-400 dark:border-zinc-700"
          >
            {clip.playingId === card.id ? "■ Dừng" : "▶ Nghe câu gốc (C)"}
          </button>
        )}

        {revealed ? (
          <div className="flex w-full flex-col items-center gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            {card.phonetic && <p className="text-zinc-500">{card.phonetic}</p>}
            {card.meaning && <p className="text-xl">{card.meaning}</p>}
            {card.example && (
              <p className="max-w-xl italic text-zinc-600 dark:text-zinc-400">
                “<Highlighted text={card.example} word={card.word} />”{" "}
                <SpeakButton text={card.example} label="Đọc câu ví dụ (E)" className="not-italic" />
              </p>
            )}
            {card.note && <p className="max-w-xl text-sm text-zinc-500">{card.note}</p>}
            {!card.meaning && !card.example && !card.note && (
              <p className="text-sm text-zinc-500">Thẻ chưa có nghĩa — sửa thẻ trong trang bộ thẻ để thêm.</p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={reveal}
            className="mt-auto rounded-xl bg-indigo-600 px-6 py-2 font-medium text-white hover:bg-indigo-500"
          >
            Xem nghĩa <span className="text-xs opacity-75">(Space)</span>
          </button>
        )}
      </section>

      {revealed && (
        <div className="grid grid-cols-4 gap-2">
          {RATING_ORDER.map((r, i) => (
            <button
              key={r}
              type="button"
              disabled={busy}
              onClick={() => void rate(r)}
              className={`flex flex-col items-center rounded-xl border bg-white py-2 disabled:opacity-50 dark:bg-zinc-900 ${RATING_STYLES[r]}`}
            >
              <span className="font-medium">
                {RATING_LABELS[r]} <span className="text-xs opacity-60">{i + 1}</span>
              </span>
              <span className="text-xs opacity-75">{formatInterval(card.preview[r])}</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
          Tự đọc từ khi hiện thẻ
        </label>
        <details>
          <summary className="cursor-pointer">Phím tắt</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {REVIEW_SHORTCUTS.map((s) => (
              <li key={s.keys}>
                <kbd className="rounded border px-1 font-mono">{s.keys}</kbd> {s.action}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
