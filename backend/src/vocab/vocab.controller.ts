import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type CreateCard,
  createCardSchema,
  type CreateDeck,
  createDeckSchema,
  daySchema,
  idSchema,
  type ImportCsv,
  importCsvSchema,
  listCardsQuerySchema,
  type ReviewCard,
  reviewCardSchema,
  type ReviewQuery,
  reviewQuerySchema,
  type UpdateCard,
  updateCardSchema,
  type UpdateDeck,
  updateDeckSchema,
} from './vocab.schemas.js';
import { VocabService } from './vocab.service.js';

@Controller()
export class VocabController {
  constructor(private readonly vocab: VocabService) {}

  // --- Decks -----------------------------------------------------------------

  @Get('decks')
  listDecks(@Query('today', { schema: daySchema }) today: string) {
    return this.vocab.listDecks(today);
  }

  @Get('decks/:id')
  getDeck(@Param('id', { schema: idSchema }) id: number, @Query('today', { schema: daySchema }) today: string) {
    return this.vocab.getDeck(id, today);
  }

  @Post('decks')
  createDeck(@Body({ schema: createDeckSchema }) body: CreateDeck) {
    return this.vocab.createDeck(body);
  }

  @Patch('decks/:id')
  @HttpCode(204)
  async updateDeck(
    @Param('id', { schema: idSchema }) id: number,
    @Body({ schema: updateDeckSchema }) body: UpdateDeck,
  ): Promise<void> {
    await this.vocab.updateDeck(id, body);
  }

  @Delete('decks/:id')
  @HttpCode(204)
  async removeDeck(@Param('id', { schema: idSchema }) id: number): Promise<void> {
    await this.vocab.removeDeck(id);
  }

  @Get('decks/:id/cards')
  listDeckCards(@Param('id', { schema: idSchema }) id: number) {
    return this.vocab.listDeckCards(id);
  }

  /** Downloads the deck as CSV (UTF-8 with BOM, opens in Excel). */
  @Get('decks/:id/export')
  async exportCsv(@Param('id', { schema: idSchema }) id: number): Promise<Response> {
    const { csv, contentDisposition } = await this.vocab.exportCsv(id);
    return new Response(csv, {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': contentDisposition },
    });
  }

  @Post('decks/:id/import')
  importCsv(@Param('id', { schema: idSchema }) id: number, @Body({ schema: importCsvSchema }) body: ImportCsv) {
    return this.vocab.importCsv(id, body.csv);
  }

  // --- Cards -----------------------------------------------------------------

  /** Cards saved while listening to one track. */
  @Get('cards')
  listTrackCards(@Query({ schema: listCardsQuerySchema }) query: { trackId: number }) {
    return this.vocab.listTrackCards(query.trackId);
  }

  @Post('cards')
  createCard(@Body({ schema: createCardSchema }) body: CreateCard) {
    return this.vocab.createCard(body);
  }

  @Patch('cards/:id')
  updateCard(@Param('id', { schema: idSchema }) id: number, @Body({ schema: updateCardSchema }) body: UpdateCard) {
    return this.vocab.updateCard(id, body);
  }

  @Delete('cards/:id')
  @HttpCode(204)
  async removeCard(@Param('id', { schema: idSchema }) id: number): Promise<void> {
    await this.vocab.removeCard(id);
  }

  @Post('cards/:id/review')
  review(@Param('id', { schema: idSchema }) id: number, @Body({ schema: reviewCardSchema }) body: ReviewCard) {
    return this.vocab.review(id, body);
  }

  // --- Review ----------------------------------------------------------------

  /** Today's queue: due cards, then new cards up to the daily limit. */
  @Get('review')
  reviewQueue(@Query({ schema: reviewQuerySchema }) query: ReviewQuery) {
    return this.vocab.reviewQueue(query);
  }
}
