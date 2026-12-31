import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AudioLinks } from '../auth/audio-links.js';
import { MYSQL_DUPLICATE, MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { addDays } from '../stats/days.js';
import { cardsFromCsv, cardsToCsv } from './csv.js';
import { previewIntervals, type Rating, RATINGS, schedule } from './sm2.js';
import { type CardRow, type DeckRow, VocabRepository } from './vocab.repository.js';
import type { CreateCard, CreateDeck, ReviewCard, ReviewQuery, UpdateCard, UpdateDeck } from './vocab.schemas.js';

/** New cards shown per day across all decks, so a big CSV import does not flood the reviews. */
export const NEW_CARDS_PER_DAY = 20;
/** Most cards sent for one review session. */
export const REVIEW_BATCH = 200;

export interface DeckResponse {
  id: number;
  name: string;
  trackId: number | null;
  trackTitle: string | null;
  cardCount: number;
  newCount: number;
  dueCount: number;
  createdAt: string;
}

export interface CardResponse {
  id: number;
  deckId: number;
  deckName: string;
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  note: string;
  /** "noun", "phrasal verb"... */
  partOfSpeech: string;
  /** Comma separated: "arrange, sort out". */
  synonyms: string;
  trackId: number | null;
  clipStartSec: number | null;
  clipEndSec: number | null;
  /** The API route that plays the card's track (signed when locked), null without a track. */
  audioUrl: string | null;
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  /** Local day the card is due; null for a new card. */
  dueDay: string | null;
  createdAt: string;
}

export interface ReviewQueueResponse {
  today: string;
  /** Cards due today or earlier (all of them, even past the batch size). */
  dueCount: number;
  /** New cards in the queue today (after the daily limit). */
  newCount: number;
  /** All new cards waiting, before the daily limit. */
  newTotal: number;
  /** Cards answered at least once today: with dueCount + newCount, how far today's review got. */
  reviewedToday: number;
  cards: (CardResponse & { preview: Record<Rating, number> })[];
}

export interface ImportResponse {
  added: number;
  /** Words already in the deck, or repeated in the file. */
  duplicates: number;
  /** Rows without a word or with a field too long. */
  invalid: number;
}

function toDeck(row: DeckRow): DeckResponse {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

function toCard(row: CardRow, links: AudioLinks): CardResponse {
  return {
    id: row.id,
    deckId: row.deckId,
    deckName: row.deckName,
    word: row.word,
    phonetic: row.phonetic,
    meaning: row.meaning,
    example: row.example,
    note: row.note,
    partOfSpeech: row.partOfSpeech,
    synonyms: row.synonyms,
    trackId: row.trackId,
    clipStartSec: row.clipStartSec,
    clipEndSec: row.clipEndSec,
    audioUrl: row.trackId === null ? null : links.path(row.trackId),
    ease: row.ease,
    intervalDays: row.intervalDays,
    repetitions: row.repetitions,
    lapses: row.lapses,
    dueDay: row.dueDay,
    createdAt: row.createdAt.toISOString(),
  };
}

/** ASCII file name for old clients; the real name goes in filename*. */
function contentDisposition(name: string): string {
  const ascii = name.normalize('NFD').replace(/[^\w .-]/g, '').trim() || 'deck';
  return `attachment; filename="${ascii}.csv"; filename*=UTF-8''${encodeURIComponent(name)}.csv`;
}

@Injectable()
export class VocabService {
  constructor(
    private readonly vocab: VocabRepository,
    private readonly links: AudioLinks,
  ) {}

  private readonly card = (row: CardRow): CardResponse => toCard(row, this.links);

  // --- Decks -----------------------------------------------------------------

  async listDecks(today: string): Promise<DeckResponse[]> {
    return (await this.vocab.deckSummaries(today)).map(toDeck);
  }

  async getDeck(id: number, today: string): Promise<DeckResponse> {
    const [row] = await this.vocab.deckSummaries(today, id);
    if (!row) throw new NotFoundException('Deck not found');
    return toDeck(row);
  }

  async createDeck(body: CreateDeck): Promise<{ id: number; name: string; trackId: number | null }> {
    const values = { name: body.name, trackId: body.trackId ?? null };
    const id = await this.deckWrite(() => this.vocab.createDeck(values));
    return { id, ...values };
  }

  async updateDeck(id: number, body: UpdateDeck): Promise<void> {
    if (!(await this.deckWrite(() => this.vocab.updateDeck(id, body)))) {
      throw new NotFoundException('Deck not found');
    }
  }

  async removeDeck(id: number): Promise<void> {
    if (!(await this.vocab.deleteDeck(id))) throw new NotFoundException('Deck not found');
  }

  private async deckWrite<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      const code = mysqlErrorCode(error);
      if (code === MYSQL_DUPLICATE) throw new ConflictException('A deck with this name already exists');
      if (code === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
  }

  // --- Cards -----------------------------------------------------------------

  async listDeckCards(deckId: number): Promise<CardResponse[]> {
    const rows = await this.vocab.cardsByDeck(deckId);
    if (rows.length === 0 && !(await this.vocab.deckExists(deckId))) throw new NotFoundException('Deck not found');
    return rows.map(this.card);
  }

  async listTrackCards(trackId: number): Promise<CardResponse[]> {
    return (await this.vocab.cardsByTrack(trackId)).map(this.card);
  }

  async createCard(body: CreateCard): Promise<CardResponse> {
    const id = await this.cardWrite(() =>
      this.vocab.createCard({
        deckId: body.deckId,
        word: body.word,
        phonetic: body.phonetic ?? '',
        meaning: body.meaning ?? '',
        example: body.example ?? '',
        note: body.note ?? '',
        partOfSpeech: body.partOfSpeech ?? '',
        synonyms: body.synonyms ?? '',
        trackId: body.trackId ?? null,
        clipStartSec: body.clipStartSec ?? null,
        clipEndSec: body.clipEndSec ?? null,
      }),
    );
    return this.getCard(id);
  }

  async updateCard(id: number, body: UpdateCard): Promise<CardResponse> {
    if (!(await this.cardWrite(() => this.vocab.updateCard(id, body)))) throw new NotFoundException('Card not found');
    return this.getCard(id);
  }

  async removeCard(id: number): Promise<void> {
    if (!(await this.vocab.deleteCard(id))) throw new NotFoundException('Card not found');
  }

  private async getCard(id: number): Promise<CardResponse> {
    const row = await this.vocab.findCard(id);
    if (!row) throw new NotFoundException('Card not found');
    return this.card(row);
  }

  private async cardWrite<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      const code = mysqlErrorCode(error);
      if (code === MYSQL_DUPLICATE) throw new ConflictException('This word is already in the deck');
      if (code === MYSQL_MISSING_PARENT) throw new NotFoundException('Deck or track not found');
      throw error;
    }
  }

  // --- Review ----------------------------------------------------------------

  /** Due cards first (oldest due first), then new cards up to the daily limit. */
  async reviewQueue({ today, deckId }: ReviewQuery): Promise<ReviewQueueResponse> {
    if (deckId !== undefined && !(await this.vocab.deckExists(deckId))) throw new NotFoundException('Deck not found');
    const [due, dueCount, newTotal, introduced, reviewedToday] = await Promise.all([
      this.vocab.dueCards(today, deckId, REVIEW_BATCH),
      this.vocab.countDue(today, deckId),
      this.vocab.countNew(deckId),
      this.vocab.introducedToday(today),
      this.vocab.reviewedOn(today, deckId),
    ]);
    const newAllowed = Math.max(0, NEW_CARDS_PER_DAY - introduced);
    const fresh = await this.vocab.newCards(deckId, Math.min(newAllowed, REVIEW_BATCH - due.length));
    return {
      today,
      dueCount,
      newCount: fresh.length,
      newTotal,
      reviewedToday,
      cards: [...due, ...fresh].map((row) => ({ ...this.card(row), preview: previewIntervals(row) })),
    };
  }

  async review(id: number, { rating, day }: ReviewCard): Promise<CardResponse> {
    const card = await this.vocab.findCard(id);
    if (!card) throw new NotFoundException('Card not found');
    const next = schedule(card, rating);
    await this.vocab.applyReview(
      id,
      { ...next, dueDay: addDays(day, next.intervalDays) },
      { day, rating: RATINGS.indexOf(rating) + 1, intervalDays: next.intervalDays, ease: next.ease },
    );
    return this.getCard(id);
  }

  // --- CSV -------------------------------------------------------------------

  async exportCsv(deckId: number): Promise<{ csv: string; contentDisposition: string }> {
    const [deck] = await this.vocab.deckSummaries('1970-01-01', deckId);
    if (!deck) throw new NotFoundException('Deck not found');
    const rows = await this.vocab.cardsByDeck(deckId);
    return { csv: cardsToCsv([...rows].reverse()), contentDisposition: contentDisposition(deck.name) };
  }

  async importCsv(deckId: number, csv: string): Promise<ImportResponse> {
    if (!(await this.vocab.deckExists(deckId))) throw new NotFoundException('Deck not found');
    const { cards, invalid } = cardsFromCsv(csv);
    if (cards.length === 0 && invalid === 0) throw new BadRequestException('No cards found in the file');
    const seen = new Set<string>();
    const unique = cards.filter((c) => {
      const key = c.word.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const added = unique.length > 0 ? await this.vocab.importCards(deckId, unique) : 0;
    return { added, duplicates: cards.length - added, invalid };
  }
}
