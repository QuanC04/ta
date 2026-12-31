import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { FETCH, type FetchFn, fetchProvider } from '../../common/fetch.js';
import type { Env } from '../../configs/env.js';
import { TracksModule } from '../tracks/tracks.module.js';
import { TranscriptsModule } from '../transcripts/transcripts.module.js';
import { AlignmentController } from './alignment.controller.js';
import { AlignmentService } from './alignment.service.js';
import { SpeechRecognizer } from './speech-recognizer.js';
import { TrackWordsRepository } from './track-words.repository.js';
import {
  EXEC_FILE,
  type ExecFileFn,
  execFileProvider,
  WHISPER_OPTIONS,
  type WhisperOptions,
  WhisperRunner,
} from './whisper.runner.js';
import { WordTimesService } from './word-times.service.js';
import { WORKERS_AI_OPTIONS, type WorkersAiOptions, WorkersAiRecognizer } from './workers-ai.recognizer.js';

@Module({
  imports: [TracksModule, TranscriptsModule],
  controllers: [AlignmentController],
  providers: [
    AlignmentService,
    WordTimesService,
    TrackWordsRepository,
    execFileProvider,
    fetchProvider,
    {
      provide: WHISPER_OPTIONS,
      inject: [ConfigService],
      // Paths in .env are relative to apps/server/, like UPLOAD_DIR.
      useFactory: (config: ConfigService<Env, true>): WhisperOptions => ({
        cli: resolve(process.cwd(), config.get('WHISPER_CLI', { infer: true })),
        model: resolve(process.cwd(), config.get('WHISPER_MODEL', { infer: true })),
        threads: config.get('WHISPER_THREADS', { infer: true }),
      }),
    },
    {
      provide: WORKERS_AI_OPTIONS,
      inject: [ConfigService],
      // Read loosely: tests load only the settings they need.
      useFactory: (config: ConfigService<Partial<Env>>): WorkersAiOptions => ({
        token: config.get('WORKERS_AI_TOKEN', { infer: true }) ?? '',
        accountId: config.get('WORKERS_AI_ACCOUNT_ID', { infer: true }) || (config.get('R2_ACCOUNT_ID', { infer: true }) ?? ''),
        model: config.get('WORKERS_AI_MODEL', { infer: true }) ?? '@cf/openai/whisper-large-v3-turbo',
      }),
    },
    {
      // Workers AI when a token is set (it runs anywhere, Render included), else whisper.cpp here.
      provide: SpeechRecognizer,
      inject: [WORKERS_AI_OPTIONS, FETCH, WHISPER_OPTIONS, EXEC_FILE],
      useFactory: (workersAi: WorkersAiOptions, fetchFn: FetchFn, whisper: WhisperOptions, exec: ExecFileFn) =>
        workersAi.token ? new WorkersAiRecognizer(workersAi, fetchFn) : new WhisperRunner(whisper, exec),
    },
  ],
})
export class AlignmentModule {}
