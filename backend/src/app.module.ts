import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createPool } from 'mysql2/promise';
import { resolve } from 'node:path';
import { AppController } from './app.controller.js';
import { AlignmentModule } from './alignment/alignment.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AppService } from './app.service.js';
import { type Env, envSchema } from './config/env.js';
import { BookmarksModule } from './bookmarks/bookmarks.module.js';
import { DictationModule } from './dictation/dictation.module.js';
import { DictionaryModule } from './dictionary/dictionary.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { FoldersModule } from './folders/folders.module.js';
import { StatsModule } from './stats/stats.module.js';
import { TracksModule } from './tracks/tracks.module.js';
import { TranscriptsModule } from './transcripts/transcripts.module.js';
import { VocabModule } from './vocab/vocab.module.js';
import { WaveformsModule } from './waveforms/waveforms.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

/** What mysql2 actually passes to the pool's 'connection' event. */
interface CallbackConnection {
  query(sql: string, callback: (error: unknown) => void): void;
}

@Module({
  imports: [
    // Reads backend/.env and stops startup with a clear message when DATABASE_URL is missing.
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>) => {
        const pool = createPool({ uri: config.get('DATABASE_URL', { infer: true }), timezone: 'Z' });
        // mysql2 reads and writes dates as UTC ('Z'); make every MySQL session UTC too,
        // so TIMESTAMP columns (and NOW() defaults) are not shifted by the server's time zone.
        // The handler runs before the new connection serves its first query. Despite the typings,
        // mysql2 emits the callback-style connection here, so query() takes a callback.
        pool.on('connection', (connection) => {
          (connection as unknown as CallbackConnection).query("SET time_zone = '+00:00'", () => undefined);
        });
        const db = drizzle({ client: pool });
        // Bring the schema up to date before the first request (single-instance app).
        await migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') });
        return { db };
      },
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
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
