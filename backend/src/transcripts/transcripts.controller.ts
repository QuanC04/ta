import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { idSchema, type SaveTranscript, saveTranscriptSchema, searchQuerySchema } from './transcripts.schemas.js';
import { TranscriptsService } from './transcripts.service.js';

@Controller()
export class TranscriptsController {
  constructor(private readonly transcripts: TranscriptsService) {}

  @Get('transcripts')
  summaries() {
    return this.transcripts.summaries();
  }

  @Get('transcripts/search')
  search(@Query('q', { schema: searchQuerySchema }) q: string) {
    return this.transcripts.search(q);
  }

  @Get('tracks/:trackId/transcript')
  get(@Param('trackId', { schema: idSchema }) trackId: number) {
    return this.transcripts.get(trackId);
  }

  @Put('tracks/:trackId/transcript')
  save(
    @Param('trackId', { schema: idSchema }) trackId: number,
    @Body({ schema: saveTranscriptSchema }) body: SaveTranscript,
  ) {
    return this.transcripts.save(trackId, body);
  }

  @Delete('tracks/:trackId/transcript')
  @HttpCode(204)
  async remove(@Param('trackId', { schema: idSchema }) trackId: number): Promise<void> {
    await this.transcripts.remove(trackId);
  }
}
