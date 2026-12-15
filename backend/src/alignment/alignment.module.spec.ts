import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { tmpdir } from 'node:os';
import { TracksRepository } from '../tracks/tracks.repository.js';
import { TranscriptsRepository } from '../transcripts/transcripts.repository.js';
import { AlignmentModule } from './alignment.module.js';
import { SpeechRecognizer } from './speech-recognizer.js';
import { TrackWordsRepository } from './track-words.repository.js';
import { WhisperRunner } from './whisper.runner.js';
import { WorkersAiRecognizer } from './workers-ai.recognizer.js';

/** The recognizer AlignmentModule picks for these settings (no MySQL: repositories are stubbed). */
async function recognizerFor(settings: Record<string, unknown>): Promise<SpeechRecognizer> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            UPLOAD_DIR: tmpdir(),
            MAX_UPLOAD_MB: 1,
            WHISPER_CLI: 'whisper/whisper-cli.exe',
            WHISPER_MODEL: 'whisper/ggml-base.en.bin',
            WHISPER_THREADS: 2,
            ...settings,
          }),
        ],
      }),
      AlignmentModule,
    ],
  })
    .overrideProvider(TracksRepository)
    .useValue({})
    .overrideProvider(TrackWordsRepository)
    .useValue({})
    .overrideProvider(TranscriptsRepository)
    .useValue({})
    .compile();
  const recognizer = moduleRef.get(SpeechRecognizer);
  await moduleRef.close();
  return recognizer;
}

describe('AlignmentModule', () => {
  it('runs whisper.cpp on this machine without a Workers AI token', async () => {
    expect(await recognizerFor({})).toBeInstanceOf(WhisperRunner);
  });

  it('uses Workers AI with a token, on the account of R2 unless it has its own', async () => {
    const recognizer = await recognizerFor({ WORKERS_AI_TOKEN: 'token', R2_ACCOUNT_ID: 'acc123' });

    expect(recognizer).toBeInstanceOf(WorkersAiRecognizer);
    expect(recognizer.model).toBe('@cf/openai/whisper-large-v3-turbo');
  });
});
