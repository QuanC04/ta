"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CardForm } from "@/components/vocab/CardForm";
import { SpeakButton } from "@/components/vocab/SpeakButton";
import {
  ApiError,
  type Card,
  type CardFields,
  createCard,
  createDeck,
  type Deck,
  listDecks,
  listTrackCards,
} from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";

/** What V (or the button) captured: the selected text and the sentence around it. */
export interface WordDraft {
  id: number;
  word: string;
  example: string;
  clipStartSec: number;
  clipEndSec: number;
}

const NEW_DECK = "new";

interface TrackWordsPanelProps {
  trackId: number;
  trackTitle: string;
  /** Set by the parent when V is pressed; a new id opens a fresh form. */
  draft: WordDraft | null;
  /** Builds a draft from the player now (selection, current line, time). */
  captureDraft: () => WordDraft;
  onDraft: (draft: WordDraft | null) => void;
  playRange: (start: number, end: number) => void;
}

/** The track's own deck: linked to it, or else named after it. */
function trackDeck(decks: Deck[], trackId: number, trackTitle: string): Deck | undefined {
  return decks.find((d) => d.trackId === trackId) ?? decks.find((d) => d.name === trackTitle.slice(0, 100));
}

export function TrackWordsPanel({ trackId, trackTitle, draft, captureDraft, onDraft, playRange }: TrackWordsPanelProps) {
  const [cards, setCards] = useState<Card[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [deckChoice, setDeckChoice] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTrackCards(trackId), listDecks()]).then(
      ([c, d]) => {
        if (cancelled) return;
        setCards(c);
        setDecks(d);
      },
      () => {}, // the player shows connection errors already
    );
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  const ownDeck = trackDeck(decks, trackId, trackTitle);
  const selectedDeck = deckChoice ?? (ownDeck ? String(ownDeck.id) : NEW_DECK);

  const save = async (fields: CardFields) => {
    if (!draft) return;
    let deckId = Number(selectedDeck);
    if (selectedDeck === NEW_DECK) {
      try {
        const deck = await createDeck(trackTitle.slice(0, 100), trackId);
        deckId = deck.id;
        setDecks(await listDecks());
      } catch (e) {
        throw new Error(e instanceof ApiError ? `Không tạo được bộ thẻ: ${e.message}` : "Không tạo được bộ thẻ.");
      }
    }
    const card = await createCard({
      deckId,
      ...fields,
      trackId,
      clipStartSec: draft.clipStartSec,
      clipEndSec: draft.clipEndSec,
    });
    setCards((list) => [...list, card].sort((a, b) => (a.clipStartSec ?? 0) - (b.clipStartSec ?? 0)));
    setSaved(`Đã lưu "${card.word}" vào bộ thẻ ${card.deckName}`);
    onDraft(null);
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          Từ vựng của bài{cards.length > 0 && <span className="font-normal text-zinc-500"> · {cards.length} từ</span>}
        </h2>
        <div className="flex items-center gap-3 text-sm">
          {ownDeck && (
            <Link href={`/vocab/${ownDeck.id}`} className="text-zinc-500 hover:underline">
              Mở bộ thẻ
            </Link>
          )}
          {!draft && (
            <button
              type="button"
              onClick={() => onDraft(captureDraft())}
              className="rounded-lg border border-indigo-300 px-3 py-1 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950"
              title="Bôi đen một từ trong lời thoại rồi bấm V"
            >
              + Lưu từ <kbd className="ml-1 font-mono text-xs opacity-70">V</kbd>
            </button>
          )}
        </div>
      </div>

      {saved && <p className="text-sm text-emerald-600 dark:text-emerald-400">{saved}</p>}

      {draft && (
        <div
          className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-950"
          onKeyDown={(e) => e.key === "Escape" && onDraft(null)}
        >
          <CardForm
            key={draft.id}
            initial={{ word: draft.word, example: draft.example }}
            submitLabel="Lưu thẻ"
            autoFocus
            onCancel={() => onDraft(null)}
            onSubmit={save}
            extra={
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <label className="flex items-center gap-1.5">
                  Bộ thẻ
                  <select
                    value={selectedDeck}
                    onChange={(e) => setDeckChoice(e.target.value)}
                    className="max-w-60 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    {!ownDeck && <option value={NEW_DECK}>Bộ thẻ mới: {trackTitle}</option>}
                    {decks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => playRange(draft.clipStartSec, draft.clipEndSec)}
                  className="rounded-full border border-zinc-300 px-2 py-0.5 hover:border-indigo-400 dark:border-zinc-700"
                >
                  ▶ Câu gốc {formatPreciseTime(draft.clipStartSec)} – {formatPreciseTime(draft.clipEndSec)}
                </button>
                <span>Esc để đóng</span>
              </div>
            }
          />
        </div>
      )}

      {cards.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {cards.map((card) => (
            <li
              key={card.id}
              className="flex items-center gap-1 rounded-full border border-zinc-200 py-0.5 pl-3 pr-1 text-sm dark:border-zinc-800"
            >
              <button
                type="button"
                onClick={() => card.clipStartSec !== null && playRange(card.clipStartSec, card.clipEndSec ?? card.clipStartSec + 5)}
                title={card.meaning ? `${card.meaning} — bấm để nghe câu gốc` : "Bấm để nghe câu gốc"}
                className="hover:text-indigo-600 dark:hover:text-indigo-400"
              >
                <span className="font-medium">{card.word}</span>
                {card.meaning && <span className="text-zinc-500"> · {card.meaning}</span>}
              </button>
              <SpeakButton text={card.word} />
            </li>
          ))}
        </ul>
      ) : (
        !draft && (
          <p className="text-xs text-zinc-500">
            Gặp từ mới? Bôi đen nó trong lời thoại rồi bấm <kbd className="rounded border px-1 font-mono">V</kbd>: thẻ lưu kèm câu
            gốc để ôn tập và nghe lại đúng chỗ đó.
          </p>
        )
      )}
    </section>
  );
}
