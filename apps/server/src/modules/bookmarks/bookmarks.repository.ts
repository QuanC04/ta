import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type Bookmark, bookmarks, tracks } from '../../database/schema.js';

export type BookmarkChanges = Partial<Pick<Bookmark, 'timeSec' | 'note'>>;

@Injectable()
export class BookmarksRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async trackExists(trackId: number): Promise<boolean> {
    const [row] = await this.db.select({ id: tracks.id }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
    return row !== undefined;
  }

  findByTrack(trackId: number): Promise<Bookmark[]> {
    return this.db
      .select()
      .from(bookmarks)
      .where(eq(bookmarks.trackId, trackId))
      .orderBy(asc(bookmarks.timeSec), asc(bookmarks.id));
  }

  async findById(id: number): Promise<Bookmark | undefined> {
    const [row] = await this.db.select().from(bookmarks).where(eq(bookmarks.id, id)).limit(1);
    return row;
  }

  async create(values: { trackId: number; timeSec: number; note: string }): Promise<Bookmark> {
    const [{ id }] = await this.db.insert(bookmarks).values(values).$returningId();
    const row = await this.findById(id);
    if (!row) throw new Error(`Bookmark ${id} vanished right after insert`);
    return row;
  }

  /** Returns false when no row has this id. */
  async update(id: number, changes: BookmarkChanges): Promise<boolean> {
    const [result] = await this.db.update(bookmarks).set(changes).where(eq(bookmarks.id, id));
    return result.affectedRows > 0;
  }

  async delete(id: number): Promise<boolean> {
    const [result] = await this.db.delete(bookmarks).where(eq(bookmarks.id, id));
    return result.affectedRows > 0;
  }
}
