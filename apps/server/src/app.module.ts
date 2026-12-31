import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { envSchema } from './configs/env.js';
import { createDatabase } from './database/create-database.js';
import { AlignmentModule } from './modules/alignment/alignment.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BookmarksModule } from './modules/bookmarks/bookmarks.module.js';
import { DictationModule } from './modules/dictation/dictation.module.js';
import { DictionaryModule } from './modules/dictionary/dictionary.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { FoldersModule } from './modules/folders/folders.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { StatsModule } from './modules/stats/stats.module.js';
import { TracksModule } from './modules/tracks/tracks.module.js';
import { TranscriptsModule } from './modules/transcripts/transcripts.module.js';
import { VocabModule } from './modules/vocab/vocab.module.js';
import { WaveformsModule } from './modules/waveforms/waveforms.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Reads apps/server/.env and stops startup with a clear message when DATABASE_URL is missing.
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createDatabase,
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    // The global guard: every route below needs the token once APP_PASSWORD is set.
    AuthModule,
    HealthModule,
    TracksModule,
    FoldersModule,
    BookmarksModule,
    WaveformsModule,
    TranscriptsModule,
    DocumentsModule,
    StatsModule,
    DictationModule,
    VocabModule,
    DictionaryModule,
    AlignmentModule,
  ],
})
export class AppModule {}
