import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, count, eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { type Transcript, type TranscriptLine, transcriptLines, transcripts } from '../db/schema.js';
import type { SaveTranscript, TranscriptSummary } from './transcripts.schemas.js';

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
