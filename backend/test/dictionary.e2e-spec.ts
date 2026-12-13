import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { DictionaryModule } from '../src/dictionary/dictionary.module.js';
import { FETCH } from '../src/dictionary/fetch.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The free dictionary knows "book"; Datamuse knows nothing; there is no Gemini key. */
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

describe('GET /dictionary (e2e, no MySQL, no network)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), DictionaryModule],
    })
      .overrideProvider(FETCH)
      .useValue(fakeFetch)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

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
});
