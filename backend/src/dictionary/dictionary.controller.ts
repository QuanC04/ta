import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { type LookupQuery, lookupQuerySchema, type TranslateInput, translateSchema } from './dictionary.schemas.js';
import { DictionaryService } from './dictionary.service.js';
import type { WordInfo } from './word-info.js';

@Controller('dictionary')
export class DictionaryController {
  constructor(private readonly dictionary: DictionaryService) {}

  /** GET /dictionary?word=fix%20up&context=... */
  @Get()
  lookup(@Query({ schema: lookupQuerySchema }) query: LookupQuery): Promise<WordInfo> {
    return this.dictionary.lookup(query.word, query.context);
  }

  @Post('translate')
  @HttpCode(200)
  translate(@Body({ schema: translateSchema }) body: TranslateInput): Promise<{ translation: string }> {
    return this.dictionary.translate(body.text);
  }
}
