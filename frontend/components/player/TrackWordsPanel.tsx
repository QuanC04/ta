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
import { Button } from "../ui/Button";
import { Card as Panel } from "../ui/Card";
import { fieldClass } from "../ui/field-styles";
import { Kbd } from "../ui/Kbd";
import { linkClass } from "../ui/link-styles";
import { Notice } from "../ui/Notice";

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
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">
          Từ vựng của bài{cards.length > 0 && <span className="font-normal text-ink-muted"> · {cards.length} từ</span>}
        </h2>
        <div className="flex items-center gap-3 text-sm">
          {ownDeck && (
            <Link href={`/vocab/${ownDeck.id}`} className={linkClass}>
              Mở bộ thẻ
            </Link>
          )}
          {!draft && (
            <Button size="sm" onClick={() => onDraft(captureDraft())} title="Bôi đen một từ trong lời thoại rồi bấm V">
              + Lưu từ <Kbd>V</Kbd>
            </Button>
          )}
        </div>
      </div>

      {saved && (
        <Notice tone="success" className="animate-fade-in">
          {saved}
        </Notice>
      )}

      {draft && (
        <div
          className="animate-fade-in rounded-control bg-sunken p-3 shadow-well"
          onKeyDown={(e) => e.key === "Escape" && onDraft(null)}
        >
          <CardForm
            key={draft.id}
            initial={{ word: draft.word, example: draft.example }}
            submitLabel="Lưu thẻ"
            autoFocus
            autoLookup
            lookupContext={draft.example}
            onCancel={() => onDraft(null)}
            onSubmit={save}
            extra={
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <label className="flex items-center gap-1.5">
                  Bộ thẻ
                  <select
                    value={selectedDeck}
                    onChange={(e) => setDeckChoice(e.target.value)}
                    className={`max-w-60 ${fieldClass} py-1`}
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
                  className="rounded-full border border-line bg-surface px-2 py-0.5 font-semibold text-ink hover:bg-sunken"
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
              className="flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pl-3 pr-1 text-sm shadow-soft"
            >
              <button
                type="button"
                onClick={() => card.clipStartSec !== null && playRange(card.clipStartSec, card.clipEndSec ?? card.clipStartSec + 5)}
                title={card.meaning ? `${card.meaning} — bấm để nghe câu gốc` : "Bấm để nghe câu gốc"}
                className="hover:underline"
              >
                <span className="font-semibold">{card.word}</span>
                {card.meaning && <span className="text-ink-muted"> · {card.meaning}</span>}
              </button>
              <SpeakButton text={card.word} />
            </li>
          ))}
        </ul>
      ) : (
        !draft && (
          <p className="text-xs text-ink-muted">
            Gặp từ mới? Bôi đen nó trong lời thoại rồi bấm <Kbd>V</Kbd>: thẻ lưu kèm câu gốc để ôn tập và nghe lại đúng chỗ đó.
          </p>
        )
      )}
    </Panel>
  );
}
