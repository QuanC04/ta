import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, gte, inArray, sql, sum } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { dictationAttempts, tracks, transcriptLines } from '../../database/schema.js';
import type { ScoredLine } from './dictation.results.js';

@Injectable()
export class DictationRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** The text of a transcript line now, or undefined when the track has no such line. */
  async lineText(trackId: number, position: number): Promise<string | undefined> {
    const [row] = await this.db
      .select({ text: transcriptLines.text })
      .from(transcriptLines)
      .where(and(eq(transcriptLines.trackId, trackId), eq(transcriptLines.position, position)))
      .limit(1);
    return row?.text;
  }

  async add(values: { trackId: number; position: number; lineText: string; score: number; day: string }): Promise<void> {
    await this.db.insert(dictationAttempts).values(values);
  }

  /**
   * Attempts at lines that still read as they did then (one track, or all), oldest first:
   * a line edited or moved since starts over.
   */
  currentAttempts(trackId?: number): Promise<ScoredLine[]> {
    return this.db
      .select({ trackId: dictationAttempts.trackId, position: dictationAttempts.position, score: dictationAttempts.score })
      .from(dictationAttempts)
      .innerJoin(
        transcriptLines,
        and(
          eq(transcriptLines.trackId, dictationAttempts.trackId),
          eq(transcriptLines.position, dictationAttempts.position),
          eq(transcriptLines.text, dictationAttempts.lineText),
        ),
      )
      .where(trackId === undefined ? undefined : eq(dictationAttempts.trackId, trackId))
      .orderBy(asc(dictationAttempts.id));
  }

  /** Lines in each track's transcript now. */
  async lineCounts(trackIds: number[]): Promise<Map<number, number>> {
    if (trackIds.length === 0) return new Map();
    const rows = await this.db
      .select({ trackId: transcriptLines.trackId, lines: count() })
      .from(transcriptLines)
      .where(inArray(transcriptLines.trackId, trackIds))
      .groupBy(transcriptLines.trackId);
    return new Map(rows.map((r) => [r.trackId, r.lines]));
  }

  async titles(trackIds: number[]): Promise<Map<number, string>> {
    if (trackIds.length === 0) return new Map();
    const rows = await this.db
      .select({ id: tracks.id, title: tracks.title })
      .from(tracks)
      .where(inArray(tracks.id, trackIds));
    return new Map(rows.map((r) => [r.id, r.title]));
  }

  /** Lines typed and the sum of their scores, per day from `fromDay` on. */
  async byDay(fromDay: string): Promise<{ day: string; lines: number; scoreSum: number }[]> {
    const rows = await this.db
      .select({ day: dictationAttempts.day, lines: count(), scoreSum: sum(dictationAttempts.score) })
      .from(dictationAttempts)
      .where(gte(dictationAttempts.day, fromDay))
      .groupBy(dictationAttempts.day)
      .orderBy(asc(dictationAttempts.day));
    return rows.map((r) => ({ day: r.day, lines: r.lines, scoreSum: Number(r.scoreSum ?? 0) }));
  }

  /** Every line ever typed, and the sum of their scores. */
  async totals(): Promise<{ lines: number; scoreSum: number }> {
    const [row] = await this.db
      .select({ lines: count(), scoreSum: sql<string | null>`sum(${dictationAttempts.score})` })
      .from(dictationAttempts);
    return { lines: row?.lines ?? 0, scoreSum: Number(row?.scoreSum ?? 0) };
  }
}
