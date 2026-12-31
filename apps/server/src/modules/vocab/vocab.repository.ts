import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, countDistinct, desc, eq, isNull, lt, lte, notInArray, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type Card, cards, decks, type NewCard, reviews, tracks } from '../../database/schema.js';
import type { CardFields } from './csv.js';

export type CardRow = Card & { deckName: string };

export interface DeckRow {
  id: number;
  name: string;
  trackId: number | null;
  trackTitle: string | null;
  createdAt: Date;
  cardCount: number;
  newCount: number;
  dueCount: number;
}

export type CardChanges = Partial<
  Pick<
    Card,
    | 'deckId'
    | 'word'
    | 'phonetic'
    | 'meaning'
    | 'example'
    | 'note'
    | 'partOfSpeech'
    | 'synonyms'
    | 'trackId'
    | 'clipStartSec'
    | 'clipEndSec'
  >
>;

export type ScheduleUpdate = Pick<Card, 'ease' | 'intervalDays' | 'repetitions' | 'lapses' | 'dueDay'>;

const IMPORT_CHUNK = 500;

@Injectable()
export class VocabRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  // --- Decks -----------------------------------------------------------------

  /** Decks with their card counts; `today` decides which cards are due. */
  async deckSummaries(today: string, deckId?: number): Promise<DeckRow[]> {
    const rows = await this.db
      .select({
        id: decks.id,
        name: decks.name,
        trackId: decks.trackId,
        trackTitle: tracks.title,
        createdAt: decks.createdAt,
        cardCount: count(cards.id),
        newCount: sql<string>`coalesce(sum(${cards.id} is not null and ${cards.dueDay} is null), 0)`,
        dueCount: sql<string>`coalesce(sum(${cards.dueDay} <= ${today}), 0)`,
      })
      .from(decks)
      .leftJoin(tracks, eq(tracks.id, decks.trackId))
      .leftJoin(cards, eq(cards.deckId, decks.id))
      .where(deckId === undefined ? undefined : eq(decks.id, deckId))
      .groupBy(decks.id, tracks.title)
      .orderBy(asc(decks.name));
    return rows.map((r) => ({
      ...r,
      cardCount: Number(r.cardCount),
      newCount: Number(r.newCount),
      dueCount: Number(r.dueCount),
    }));
  }

  async deckExists(id: number): Promise<boolean> {
    const [row] = await this.db.select({ id: decks.id }).from(decks).where(eq(decks.id, id)).limit(1);
    return row !== undefined;
  }

  async createDeck(values: { name: string; trackId: number | null }): Promise<number> {
    const [{ id }] = await this.db.insert(decks).values(values).$returningId();
    return id;
  }

  /** Returns false when no deck has this id. */
  async updateDeck(id: number, changes: { name?: string; trackId?: number | null }): Promise<boolean> {
    const [result] = await this.db.update(decks).set(changes).where(eq(decks.id, id));
    return result.affectedRows > 0;
  }

  /** Cards and their reviews go with the deck through the foreign key cascade. */
  async deleteDeck(id: number): Promise<boolean> {
    const [result] = await this.db.delete(decks).where(eq(decks.id, id));
    return result.affectedRows > 0;
  }

  // --- Cards -----------------------------------------------------------------

  private selectCards(where: SQL | undefined) {
    return this.db
      .select({ card: cards, deckName: decks.name })
      .from(cards)
      .innerJoin(decks, eq(decks.id, cards.deckId))
      .where(where);
  }

  private static flat(rows: { card: Card; deckName: string }[]): CardRow[] {
    return rows.map((r) => ({ ...r.card, deckName: r.deckName }));
  }

  async cardsByDeck(deckId: number): Promise<CardRow[]> {
    const rows = await this.selectCards(eq(cards.deckId, deckId)).orderBy(desc(cards.createdAt), desc(cards.id));
    return VocabRepository.flat(rows);
  }

  async cardsByTrack(trackId: number): Promise<CardRow[]> {
    const rows = await this.selectCards(eq(cards.trackId, trackId)).orderBy(
      asc(cards.clipStartSec),
      asc(cards.id),
    );
    return VocabRepository.flat(rows);
  }

  async findCard(id: number): Promise<CardRow | undefined> {
    const rows = await this.selectCards(eq(cards.id, id)).limit(1);
    return VocabRepository.flat(rows)[0];
  }

  async createCard(values: NewCard): Promise<number> {
    const [{ id }] = await this.db.insert(cards).values(values).$returningId();
    return id;
  }

  async updateCard(id: number, changes: CardChanges): Promise<boolean> {
    const [result] = await this.db.update(cards).set(changes).where(eq(cards.id, id));
    return result.affectedRows > 0;
  }

  async deleteCard(id: number): Promise<boolean> {
    const [result] = await this.db.delete(cards).where(eq(cards.id, id));
    return result.affectedRows > 0;
  }

  // --- Review ----------------------------------------------------------------

  async dueCards(today: string, deckId: number | undefined, limit: number): Promise<CardRow[]> {
    const rows = await this.selectCards(
      and(lte(cards.dueDay, today), deckId === undefined ? undefined : eq(cards.deckId, deckId)),
    )
      .orderBy(asc(cards.dueDay), asc(cards.id))
      .limit(limit);
    return VocabRepository.flat(rows);
  }

  async newCards(deckId: number | undefined, limit: number): Promise<CardRow[]> {
    if (limit <= 0) return [];
    const rows = await this.selectCards(
      and(isNull(cards.dueDay), deckId === undefined ? undefined : eq(cards.deckId, deckId)),
    )
      .orderBy(asc(cards.id))
      .limit(limit);
    return VocabRepository.flat(rows);
  }

  async countDue(today: string, deckId?: number): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(cards)
      .where(and(lte(cards.dueDay, today), deckId === undefined ? undefined : eq(cards.deckId, deckId)));
    return Number(row?.n ?? 0);
  }

  async countNew(deckId?: number): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(cards)
      .where(and(isNull(cards.dueDay), deckId === undefined ? undefined : eq(cards.deckId, deckId)));
    return Number(row?.n ?? 0);
  }

  /** Cards seen for the first time today (their first review is today), across all decks. */
  async introducedToday(today: string): Promise<number> {
    const seenBefore = this.db.select({ id: reviews.cardId }).from(reviews).where(lt(reviews.day, today));
    const [row] = await this.db
      .select({ n: countDistinct(reviews.cardId) })
      .from(reviews)
      .where(and(eq(reviews.day, today), notInArray(reviews.cardId, seenBefore)));
    return Number(row?.n ?? 0);
  }

  /** Cards answered at least once today (in one deck, or all). */
  async reviewedOn(today: string, deckId?: number): Promise<number> {
    const [row] = await this.db
      .select({ n: countDistinct(reviews.cardId) })
      .from(reviews)
      .innerJoin(cards, eq(cards.id, reviews.cardId))
      .where(and(eq(reviews.day, today), deckId === undefined ? undefined : eq(cards.deckId, deckId)));
    return Number(row?.n ?? 0);
  }

  /** Saves the new schedule and the answer together. */
  async applyReview(
    id: number,
    update: ScheduleUpdate,
    review: { day: string; rating: number; intervalDays: number; ease: number },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(cards).set(update).where(eq(cards.id, id));
      await tx.insert(reviews).values({ cardId: id, ...review });
    });
  }

  // --- CSV -------------------------------------------------------------------

  /**
   * Adds the cards whose word is not in the deck yet. Words that the database collation
   * treats as equal (case, accents) are skipped by the no-op upsert; the count of added
   * cards comes from the deck size before and after, inside one transaction.
   */
  async importCards(deckId: number, fields: CardFields[]): Promise<number> {
    return this.db.transaction(async (tx) => {
      const size = async () => {
        const [row] = await tx.select({ n: count() }).from(cards).where(eq(cards.deckId, deckId));
        return Number(row?.n ?? 0);
      };
      const before = await size();
      for (let i = 0; i < fields.length; i += IMPORT_CHUNK) {
        await tx
          .insert(cards)
          .values(fields.slice(i, i + IMPORT_CHUNK).map((f) => ({ deckId, ...f })))
          .onDuplicateKeyUpdate({ set: { word: sql`${cards.word}` } });
      }
      return (await size()) - before;
    });
  }
}
