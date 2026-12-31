import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { daySchema, idSchema, type RecordAttempt, recordAttemptSchema } from './dictation.schemas.js';
import { DictationService } from './dictation.service.js';

@Controller()
export class DictationController {
  constructor(private readonly dictation: DictationService) {}

  @Get('tracks/:id/dictation')
  forTrack(@Param('id', { schema: idSchema }) id: number) {
    return this.dictation.forTrack(id);
  }

  @Post('tracks/:id/dictation')
  @HttpCode(204)
  async record(
    @Param('id', { schema: idSchema }) id: number,
    @Body({ schema: recordAttemptSchema }) body: RecordAttempt,
  ): Promise<void> {
    await this.dictation.record(id, body);
  }

  @Get('dictation/progress')
  progress() {
    return this.dictation.progress();
  }

  @Get('dictation/stats')
  stats(@Query('today', { schema: daySchema }) today: string) {
    return this.dictation.stats(today);
  }
}
