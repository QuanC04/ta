import { Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import type { Bookmark } from '../../database/schema.js';
import { BookmarksRepository } from './bookmarks.repository.js';
import type { CreateBookmark, UpdateBookmark } from './bookmarks.schemas.js';

export interface BookmarkResponse {
  id: number;
  trackId: number;
  timeSec: number;
  note: string;
  createdAt: string;
}

function toResponse(row: Bookmark): BookmarkResponse {
  return {
    id: row.id,
    trackId: row.trackId,
    timeSec: row.timeSec,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class BookmarksService {
  constructor(private readonly bookmarks: BookmarksRepository) {}

  async listForTrack(trackId: number): Promise<BookmarkResponse[]> {
    const rows = await this.bookmarks.findByTrack(trackId);
    if (rows.length === 0 && !(await this.bookmarks.trackExists(trackId))) {
      throw new NotFoundException('Track not found');
    }
    return rows.map(toResponse);
  }

  async create(trackId: number, body: CreateBookmark): Promise<BookmarkResponse> {
    try {
      const row = await this.bookmarks.create({ trackId, timeSec: body.timeSec, note: body.note ?? '' });
      return toResponse(row);
    } catch (error) {
      // The foreign key is the check that the track exists.
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
  }

  async update(id: number, body: UpdateBookmark): Promise<BookmarkResponse> {
    if (!(await this.bookmarks.update(id, body))) throw new NotFoundException('Bookmark not found');
    const row = await this.bookmarks.findById(id);
    if (!row) throw new NotFoundException('Bookmark not found');
    return toResponse(row);
  }

  async remove(id: number): Promise<void> {
    if (!(await this.bookmarks.delete(id))) throw new NotFoundException('Bookmark not found');
  }
}
