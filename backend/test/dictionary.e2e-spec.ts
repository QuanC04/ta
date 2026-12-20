import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { DictionaryModule } from '../src/dictionary/dictionary.module.js';
import { GEMINI_OPTIONS } from '../src/dictionary/gemini.client.js';
import { FETCH } from '../src/common/fetch.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The free dictionary knows "book"; Datamuse knows nothing. */
const fakeFetch = vi.fn(async (url: string) => {
  if (url.endsWith('/entries/en/book')) {
    return json([
      {
        phonetics: [{ text: '/bʊk/', audio: 'https://x/book-uk.mp3' }],
        meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A text.', example: 'I read a book.' }] }],
      },
    ]);
  }
  if (url.includes('dictionaryapi')) return json({ title: 'No Definitions Found' }, 404);
  return json([]);
});

describe('/dictionary (e2e, no MySQL, no network)', () => {
  let app: NestExpressApplication;
  const options = { apiKey: '', model: 'test' };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), DictionaryModule],
    })
      .overrideProvider(FETCH)
      .useValue(fakeFetch)
      .overrideProvider(GEMINI_OPTIONS)
      .useValue(options)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());
  afterEach(() => {
    options.apiKey = '';
  });

  it('looks a word up in the free dictionary', async () => {
    const res = await request(app.getHttpServer()).get('/dictionary').query({ word: 'book' }).expect(200);

    expect(res.body).toEqual({
      word: 'book',
      phonetic: '/bʊk/',
      partOfSpeech: 'noun',
      meaning: '',
      example: 'I read a book.',
      synonyms: [],
      source: 'dictionary',
    });
  });

  it('answers 400 without a word and 404 for an unknown one', async () => {
    await request(app.getHttpServer()).get('/dictionary').expect(400);
    await request(app.getHttpServer()).get('/dictionary').query({ word: '123' }).expect(400);
    await request(app.getHttpServer()).get('/dictionary').query({ word: 'qwzx' }).expect(404);
  });

  it('rejects invalid translation input and reports a missing key', async () => {
    const translate = (text: string) => request(app.getHttpServer()).post('/dictionary/translate').send({ text });
    await translate('  ').expect(400);
    await translate('a'.repeat(5001)).expect(400);
    await translate('Good morning.').expect(503);
  });

  it('retries an empty translation and reuses only a successful result', async () => {
    options.apiKey = 'test';
    const translate = () => request(app.getHttpServer()).post('/dictionary/translate').send({ text: 'Good morning.' });
    const answer = { translation: 'Chào buổi sáng.' };
    fakeFetch.mockClear();
    fakeFetch.mockResolvedValueOnce(json({ output_text: '{"translation":" "}' }));
    fakeFetch.mockResolvedValueOnce(json({ output_text: JSON.stringify(answer) }));
    await translate().expect(502);
    await translate().expect(200, answer);
    await translate().expect(200, answer);
    expect(fakeFetch).toHaveBeenCalledTimes(2);
  });
});
