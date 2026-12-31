import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type NewTrack, type Track, tracks } from '../../database/schema.js';

export type ProgressChanges = Partial<Pick<Track, 'positionSec' | 'playbackRate' | 'durationSec'>>;

/** All SQL for the tracks table. */
@Injectable()
export class TracksRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  findAll(): Promise<Track[]> {
    return this.db.select().from(tracks).orderBy(desc(tracks.createdAt), desc(tracks.id));
  }

  /** Tracks whose MP3 has exactly this many bytes: the only ones an upload can be a copy of. */
  findBySize(sizeBytes: number): Promise<Track[]> {
    return this.db.select().from(tracks).where(eq(tracks.sizeBytes, sizeBytes));
  }

  async findById(id: number): Promise<Track | undefined> {
    const [row] = await this.db.select().from(tracks).where(eq(tracks.id, id)).limit(1);
    return row;
  }

  async create(values: NewTrack): Promise<Track> {
    const [{ id }] = await this.db.insert(tracks).values(values).$returningId();
    const row = await this.findById(id);
    if (!row) throw new Error(`Track ${id} vanished right after insert`);
    return row;
  }

  /** Returns false when no row has this id. */
  async updateProgress(id: number, changes: ProgressChanges): Promise<boolean> {
    const [result] = await this.db
      .update(tracks)
      .set({ ...changes, lastPlayedAt: new Date() })
      .where(eq(tracks.id, id));
    return result.affectedRows > 0;
  }

  /** Returns false when no row has this id. */
  async update(id: number, changes: Partial<Pick<Track, 'title' | 'folderId'>>): Promise<boolean> {
    const [result] = await this.db.update(tracks).set(changes).where(eq(tracks.id, id));
    return result.affectedRows > 0;
  }

  /** Records the hash of a track's MP3, for tracks stored before hashes were kept. */
  async setSha256(id: number, sha256: string): Promise<void> {
    await this.db.update(tracks).set({ sha256 }).where(eq(tracks.id, id));
  }

  /** Returns false when no row has this id. */
  async delete(id: number): Promise<boolean> {
    const [result] = await this.db.delete(tracks).where(eq(tracks.id, id));
    return result.affectedRows > 0;
  }
}
