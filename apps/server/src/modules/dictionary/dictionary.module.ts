import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../configs/env.js';
import { DictionaryController } from './dictionary.controller.js';
import { DictionaryService } from './dictionary.service.js';
import { fetchProvider } from '../../common/fetch.js';
import { FreeDictionaryClient } from './free-dictionary.client.js';
import { GEMINI_OPTIONS, GeminiClient, type GeminiOptions } from './gemini.client.js';
import { VILAO_OPTIONS, VilaoClient, type VilaoOptions } from './vilao.client.js';

@Module({
  controllers: [DictionaryController],
  providers: [
    DictionaryService,
    FreeDictionaryClient,
    VilaoClient,
    GeminiClient,
    fetchProvider,
    {
      provide: VILAO_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): VilaoOptions => ({
        apiKey: config.get('VILAO_API_KEY', { infer: true }),
        baseUrl: config.get('VILAO_BASE_URL', { infer: true }),
        model: config.get('VILAO_MODEL', { infer: true }),
      }),
    },
    {
      provide: GEMINI_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): GeminiOptions => ({
        apiKey: config.get('GEMINI_API_KEY', { infer: true }) ?? '',
        model: config.get('GEMINI_MODEL', { infer: true }) ?? 'gemini-3.5-flash-lite',
      }),
    },
  ],
})
export class DictionaryModule {}
