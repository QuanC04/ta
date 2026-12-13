import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import type { Env } from '../config/env.js';
import { TracksModule } from '../tracks/tracks.module.js';
import { AlignmentController } from './alignment.controller.js';
import { AlignmentService } from './alignment.service.js';
import { TrackWordsRepository } from './track-words.repository.js';
import { execFileProvider, WHISPER_OPTIONS, type WhisperOptions, WhisperRunner } from './whisper.runner.js';

@Module({
  imports: [TracksModule],
  controllers: [AlignmentController],
  providers: [
    AlignmentService,
    TrackWordsRepository,
    WhisperRunner,
    execFileProvider,
    {
      provide: WHISPER_OPTIONS,
      inject: [ConfigService],
      // Paths in .env are relative to backend/, like UPLOAD_DIR.
      useFactory: (config: ConfigService<Env, true>): WhisperOptions => ({
        cli: resolve(process.cwd(), config.get('WHISPER_CLI', { infer: true })),
        model: resolve(process.cwd(), config.get('WHISPER_MODEL', { infer: true })),
        threads: config.get('WHISPER_THREADS', { infer: true }),
      }),
    },
  ],
})
export class AlignmentModule {}
