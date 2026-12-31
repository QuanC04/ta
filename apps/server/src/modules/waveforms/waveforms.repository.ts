import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { waveforms } from '../../database/schema.js';
import type { SaveWaveform, WaveformResponse } from './waveforms.schemas.js';

@Injectable()
export class WaveformsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async find(trackId: number): Promise<WaveformResponse | undefined> {
    const [row] = await this.db
      .select({ pointsPerSec: waveforms.pointsPerSec, peaks: waveforms.peaks })
      .from(waveforms)
      .where(eq(waveforms.trackId, trackId))
      .limit(1);
    return row;
  }

  /** Insert or replace in one statement. */
  async upsert(trackId: number, data: SaveWaveform): Promise<void> {
    await this.db
      .insert(waveforms)
      .values({ trackId, ...data })
      .onDuplicateKeyUpdate({ set: { pointsPerSec: data.pointsPerSec, peaks: data.peaks } });
  }
}
