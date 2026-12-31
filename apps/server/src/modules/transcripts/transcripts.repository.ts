import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, count, eq, like } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type Transcript, type TranscriptLine, tracks, transcriptLines, transcripts } from '../../database/schema.js';
import type { SaveTranscript, TranscriptMatch, TranscriptSummary } from './transcripts.schemas.js';

/** LIKE pattern for text anywhere in a line: % and _ typed by the learner are taken literally. */
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

@Injectable()
export class TranscriptsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async find(trackId: number): Promise<{ transcript: Transcript; lines: TranscriptLine[] } | undefined> {
    const [transcript] = await this.db.select().from(transcripts).where(eq(transcripts.trackId, trackId)).limit(1);
    if (!transcript) return undefined;
    const lines = await this.db
      .select()
      .from(transcriptLines)
      .where(eq(transcriptLines.trackId, trackId))
      .orderBy(asc(transcriptLines.position));
    return { transcript, lines };
  }

  /** Lines containing `text` (any case, as the column's collation compares), by track title then line. */
  search(text: string, limit: number): Promise<TranscriptMatch[]> {
    return this.db
      .select({
        trackId: tracks.id,
        title: tracks.title,
        position: transcriptLines.position,
        speaker: transcriptLines.speaker,
        text: transcriptLines.text,
        startSec: transcriptLines.startSec,
      })
      .from(transcriptLines)
      .innerJoin(tracks, eq(tracks.id, transcriptLines.trackId))
      .where(like(transcriptLines.text, containing(text)))
      .orderBy(asc(tracks.title), asc(tracks.id), asc(transcriptLines.position))
      .limit(limit);
  }

  async summaries(): Promise<TranscriptSummary[]> {
    const rows = await this.db
      .select({
        trackId: transcripts.trackId,
        label: transcripts.label,
        lineCount: count(transcriptLines.id),
        syncedCount: count(transcriptLines.startSec),
      })
      .from(transcripts)
      .leftJoin(transcriptLines, eq(transcriptLines.trackId, transcripts.trackId))
      .groupBy(transcripts.trackId);
    return rows.map((r) => ({ ...r, lineCount: Number(r.lineCount), syncedCount: Number(r.syncedCount) }));
  }

  /** Replaces header and lines in one transaction, so readers never see half a transcript. */
  async replace(trackId: number, data: SaveTranscript): Promise<void> {
    await this.db.transaction(async (tx) => {
      const updatedAt = new Date();
      await tx
        .insert(transcripts)
        .values({ trackId, label: data.label, updatedAt })
        .onDuplicateKeyUpdate({ set: { label: data.label, updatedAt } });
      await tx.delete(transcriptLines).where(eq(transcriptLines.trackId, trackId));
      if (data.lines.length > 0) {
        await tx.insert(transcriptLines).values(data.lines.map((line, position) => ({ trackId, position, ...line })));
      }
    });
  }

  /** Lines go with the header through the foreign key cascade. */
  async delete(trackId: number): Promise<boolean> {
    const [result] = await this.db.delete(transcripts).where(eq(transcripts.trackId, trackId));
    return result.affectedRows > 0;
  }
}
