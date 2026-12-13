import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { BookmarksService } from './bookmarks.service.js';
import {
  type CreateBookmark,
  createBookmarkSchema,
  idSchema,
  type UpdateBookmark,
  updateBookmarkSchema,
} from './bookmarks.schemas.js';

@Controller()
export class BookmarksController {
  constructor(private readonly bookmarks: BookmarksService) {}

  @Get('tracks/:trackId/bookmarks')
  list(@Param('trackId', { schema: idSchema }) trackId: number) {
    return this.bookmarks.listForTrack(trackId);
  }

  @Post('tracks/:trackId/bookmarks')
  create(
    @Param('trackId', { schema: idSchema }) trackId: number,
    @Body({ schema: createBookmarkSchema }) body: CreateBookmark,
  ) {
    return this.bookmarks.create(trackId, body);
  }

  @Patch('bookmarks/:id')
  update(@Param('id', { schema: idSchema }) id: number, @Body({ schema: updateBookmarkSchema }) body: UpdateBookmark) {
    return this.bookmarks.update(id, body);
  }

  @Delete('bookmarks/:id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: number): Promise<void> {
    await this.bookmarks.remove(id);
  }
}
