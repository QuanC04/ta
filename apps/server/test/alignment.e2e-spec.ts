import { NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { tmpdir } from 'node:os';
import request from 'supertest';
import { AlignmentModule } from '../src/modules/alignment/alignment.module.js';
import { TrackWordsRepository } from '../src/modules/alignment/track-words.repository.js';
import { SpeechRecognizer } from '../src/modules/alignment/speech-recognizer.js';
import type { TimedWord } from '../src/modules/alignment/align.js';
import { configureApplication } from '../src/configure-application.js';
import { TracksRepository } from '../src/modules/tracks/tracks.repository.js';
import { TracksService } from '../src/modules/tracks/tracks.service.js';
import { TranscriptsRepository } from '../src/modules/transcripts/transcripts.repository.js';

/** Track 1 exists; Whisper hears it as below; stored words live in a Map instead of MySQL. */
const heard: TimedWord[] = [
  { text: 'Track', start: 0.5, end: 0.8 },
  { text: 'one.', start: 0.9, end: 1.2 },
  { text: 'Hello?', start: 14, end: 14.5 },
  { text: 'Hi,', start: 15.6, end: 15.8 },
  { text: 'Clive.', start: 16.3, end: 16.6 },
];
const tracks = {
  findOne: vi.fn(async (id: number) => {
    if (id !== 1) throw new NotFoundException('Track not found');
    return { id };
  }),
  withAudioFile: vi.fn((_id: number, use: (path: string) => Promise<unknown>) => use('D:\\uploads\\track-1.mp3')),
};
const stored = new Map<number, { model: string; words: TimedWord[] }>();
const trackWords = {
  find: vi.fn(async (id: number) => stored.get(id)),
  save: vi.fn(async (id: number, model: string, words: TimedWord[]) => void stored.set(id, { model, words })),
};
/** Only track 1 has a saved transcript. */
const transcripts = {
  find: vi.fn(async (id: number) =>
    id === 1
      ? {
          transcript: { trackId: 1, label: null, updatedAt: new Date('2026-12-16T00:00:00Z') },
          lines: [
            { position: 0, speaker: 'Debbie', text: 'Hello?', startSec: 13.8, endSec: null },
            { position: 1, speaker: 'Clive', text: 'Hi, Clive.', startSec: 15.4, endSec: null },
          ],
        }
      : undefined,
  ),
};
const whisper = {
  model: 'ggml-base.en',
  secondsPerAudioSecond: 0.16,
  installed: vi.fn(async () => true),
  transcribe: vi.fn(async () => heard),
};

describe('Alignment API (e2e, no MySQL, no Whisper)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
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
            }),
          ],
        }),
        AlignmentModule,
      ],
    })
      .overrideProvider(TracksService)
      .useValue(tracks)
      .overrideProvider(TracksRepository)
      .useValue({})
      .overrideProvider(TrackWordsRepository)
      .useValue(trackWords)
      .overrideProvider(TranscriptsRepository)
      .useValue(transcripts)
      .overrideProvider(SpeechRecognizer)
      .useValue(whisper)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('says whether Whisper is installed', async () => {
    const res = await request(app.getHttpServer()).get('/alignment').expect(200);
    expect(res.body).toEqual({ installed: true, model: 'ggml-base.en', secondsPerAudioSecond: 0.16 });
  });

  it('has no word times before Whisper has heard the track', async () => {
    const res = await request(app.getHttpServer()).get('/tracks/1/word-times').expect(200);
    expect(res.body).toEqual({ model: null, lines: [] });
  });

  it('syncs the lines, then reuses what Whisper heard', async () => {
    const first = await request(app.getHttpServer())
      .post('/tracks/1/align')
      .send({ lines: ['Hello?', 'Hi, Clive.'] })
      .expect(200);
    expect(first.body).toMatchObject({ model: 'ggml-base.en', heardWords: 5, cached: false });
    expect(first.body.lines).toEqual([
      { startSec: 13.8, endSec: null, confidence: 1 },
      { startSec: 15.4, endSec: 16.9, confidence: 1 },
    ]);

    const again = await request(app.getHttpServer())
      .post('/tracks/1/align')
      .send({ lines: ['Hello? Hi,', 'Clive.'] })
      .expect(200);
    expect(again.body).toMatchObject({ cached: true, elapsedSec: 0 });
    expect(again.body.lines.map((l: { startSec: number }) => l.startSec)).toEqual([13.8, 16.1]);
    expect(whisper.transcribe).toHaveBeenCalledTimes(1);
  });

  it('returns the heard words to build a transcript from', async () => {
    const res = await request(app.getHttpServer()).post('/tracks/1/transcribe').send({}).expect(200);
    expect(res.body).toMatchObject({ model: 'ggml-base.en', cached: true, elapsedSec: 0 });
    expect(res.body.words).toHaveLength(5);
    expect(res.body.words[2]).toEqual({ text: 'Hello?', startSec: 14, endSec: 14.5 });
    expect(whisper.transcribe).toHaveBeenCalledTimes(1); // heard once, while syncing above
  });

  it('times each word of the saved transcript from what Whisper heard', async () => {
    const res = await request(app.getHttpServer()).get('/tracks/1/word-times').expect(200);
    expect(res.body).toEqual({
      model: 'ggml-base.en',
      lines: [
        [[13.8, 14.3]],
        [
          [15.4, 15.6],
          [16.1, 16.4],
        ],
      ],
    });
    expect(whisper.transcribe).toHaveBeenCalledTimes(1); // never makes Whisper listen
  });

  it('rejects a bad track id or body', async () => {
    await request(app.getHttpServer()).post('/tracks/abc/align').send({ lines: ['Hi.'] }).expect(400);
    await request(app.getHttpServer()).post('/tracks/1/align').send({ lines: [] }).expect(400);
    await request(app.getHttpServer()).post('/tracks/1/align').send({}).expect(400);
    await request(app.getHttpServer()).post('/tracks/1/align').send({ lines: [123] }).expect(400);
    await request(app.getHttpServer()).post('/tracks/abc/transcribe').send({}).expect(400);
    await request(app.getHttpServer()).post('/tracks/1/transcribe').send({ force: 'yes' }).expect(400);
    await request(app.getHttpServer()).get('/tracks/abc/word-times').expect(400);
  });

  it('answers 404 for an unknown track', async () => {
    await request(app.getHttpServer()).post('/tracks/99/align').send({ lines: ['Hi.'] }).expect(404);
    await request(app.getHttpServer()).post('/tracks/99/transcribe').send({}).expect(404);
    await request(app.getHttpServer()).get('/tracks/99/word-times').expect(404);
  });

  it('answers 503 when Whisper is not installed and the track was never heard', async () => {
    whisper.installed.mockResolvedValueOnce(false);
    const res = await request(app.getHttpServer())
      .post('/tracks/1/align')
      .send({ lines: ['Hi.'], force: true })
      .expect(503);
    expect(res.body.message).toContain('install-whisper.ps1');

    whisper.installed.mockResolvedValueOnce(false);
    await request(app.getHttpServer()).post('/tracks/1/transcribe').send({ force: true }).expect(503);
  });
});
