import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { type RecordListening, recordListeningSchema, statsQuerySchema } from './stats.schemas.js';
import { StatsService } from './stats.service.js';

@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  summary(@Query('today', { schema: statsQuerySchema }) today: string) {
    return this.stats.summary(today);
  }

  @Post('listening')
  @HttpCode(204)
  async record(@Body({ schema: recordListeningSchema }) body: RecordListening): Promise<void> {
    await this.stats.record(body);
  }
}
