import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../../types/database.js';
import { trackWords } from '../../database/schema.js';
import type { TimedWord } from './align.js';

export interface StoredWords {
  model: string;
  words: TimedWord[];
}

const storedSchema = z.array(z.tuple([z.string(), z.number(), z.number()]));

/** Compact JSON for the `words` column: [[text, startMs, endMs], ...]. */
export function encodeWords(words: readonly TimedWord[]): string {
  return JSON.stringify(words.map((w) => [w.text, Math.round(w.start * 1000), Math.round(w.end * 1000)]));
}

/** null when the column does not hold what encodeWords writes: the track is heard again. */
export function decodeWords(json: string): TimedWord[] | null {
  try {
    const parsed = storedSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data.map(([text, start, end]) => ({ text, start: start / 1000, end: end / 1000 })) : null;
  } catch {
    return null;
  }
}

@Injectable()
export class TrackWordsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async find(trackId: number): Promise<StoredWords | undefined> {
    const [row] = await this.db
      .select({ model: trackWords.model, words: trackWords.words })
      .from(trackWords)
      .where(eq(trackWords.trackId, trackId))
      .limit(1);
    const words = row ? decodeWords(row.words) : null;
    return row && words ? { model: row.model, words } : undefined;
  }

  /** Insert or replace in one statement. */
  async save(trackId: number, model: string, words: readonly TimedWord[]): Promise<void> {
    const encoded = encodeWords(words);
    await this.db
      .insert(trackWords)
      .values({ trackId, model, words: encoded })
      .onDuplicateKeyUpdate({ set: { model, words: encoded, createdAt: new Date() } });
  }
}
