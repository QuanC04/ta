import { Controller, Get, Query } from '@nestjs/common';
import { type LookupQuery, lookupQuerySchema } from './dictionary.schemas.js';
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
}
