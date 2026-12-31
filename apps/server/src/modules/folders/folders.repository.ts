import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, count, eq } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type Folder, folders, tracks } from '../../database/schema.js';

export type FolderWithCount = Folder & { trackCount: number };
export type FolderChanges = Partial<Pick<Folder, 'name' | 'level'>>;

@Injectable()
export class FoldersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** All folders by name, each with its number of tracks (one query). */
  async findAll(): Promise<FolderWithCount[]> {
    const rows = await this.db
      .select({
        id: folders.id,
        name: folders.name,
        level: folders.level,
        createdAt: folders.createdAt,
        trackCount: count(tracks.id),
      })
      .from(folders)
      .leftJoin(tracks, eq(tracks.folderId, folders.id))
      .groupBy(folders.id)
      .orderBy(asc(folders.name));
    return rows.map((r) => ({ ...r, trackCount: Number(r.trackCount) }));
  }

  async findById(id: number): Promise<Folder | undefined> {
    const [row] = await this.db.select().from(folders).where(eq(folders.id, id)).limit(1);
    return row;
  }

  async create(values: { name: string; level: string | null }): Promise<Folder> {
    const [{ id }] = await this.db.insert(folders).values(values).$returningId();
    const row = await this.findById(id);
    if (!row) throw new Error(`Folder ${id} vanished right after insert`);
    return row;
  }

  /** Returns false when no row has this id. */
  async update(id: number, changes: FolderChanges): Promise<boolean> {
    const [result] = await this.db.update(folders).set(changes).where(eq(folders.id, id));
    return result.affectedRows > 0;
  }

  /** Tracks in the folder are kept and become unfiled (ON DELETE SET NULL). */
  async delete(id: number): Promise<boolean> {
    const [result] = await this.db.delete(folders).where(eq(folders.id, id));
    return result.affectedRows > 0;
  }
}
