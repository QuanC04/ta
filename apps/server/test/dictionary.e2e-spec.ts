import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApplication } from '../src/configure-application.js';
import { DictionaryModule } from '../src/modules/dictionary/dictionary.module.js';
import { GEMINI_OPTIONS } from '../src/modules/dictionary/gemini.client.js';
import { VILAO_OPTIONS } from '../src/modules/dictionary/vilao.client.js';
import { FETCH } from '../src/common/fetch.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The free dictionary knows "book"; Datamuse knows nothing. */
const fakeFetch = vi.fn(async (url: string, _init?: RequestInit) => {
  if (url === 'https://example.com/v1/chat/completions') {
    const sense = { meaning: 'đặt trước', partOfSpeech: 'verb', example: 'Book a room.', synonyms: ['reserve'], phonetic: 'ignored' };
    return json({ choices: [{ message: { content: JSON.stringify(sense) } }] });
  }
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
  const vilao = { apiKey: '', model: 'vgpt/gpt-5.6-luna', baseUrl: 'https://example.com/v1/' };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), DictionaryModule],
    })
      .overrideProvider(FETCH)
      .useValue(fakeFetch)
      .overrideProvider(GEMINI_OPTIONS)
      .useValue(options)
      .overrideProvider(VILAO_OPTIONS)
      .useValue(vilao)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    await app.init();
  });

  afterAll(() => app.close());
  afterEach(() => {
    options.apiKey = '';
    vilao.apiKey = '';
  });

  it('uses only Vilao when it works and keeps the two credentials separate', async () => {
    vilao.apiKey = 'primary';
    options.apiKey = 'backup';
    fakeFetch.mockClear();
    fakeFetch.mockResolvedValueOnce(json({ choices: [{ message: { content: '```json\n{"translation":"Chào bạn!"}\n```' } }] }));
    await request(app.getHttpServer()).post('/dictionary/translate').send({ text: 'Hello!' }).expect(200, { translation: 'Chào bạn!' });
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    const [url, init] = fakeFetch.mock.calls[0];
    expect(url).toBe('https://example.com/v1/chat/completions');
    expect(init?.headers).toEqual({ Authorization: 'Bearer primary', 'Content-Type': 'application/json' });
    expect(JSON.parse(init?.body as string)).toMatchObject({
      model: vilao.model, messages: [{ role: 'system' }, { role: 'user', content: 'Hello!' }],
    });
  });

  it.each([402, 429, 503, 200, 'timeout'] as const)('falls back to Gemini on Vilao failure (%s)', async (status) => {
    vilao.apiKey = 'primary';
    options.apiKey = 'backup';
    fakeFetch.mockClear();
    if (status === 'timeout') {
      fakeFetch.mockRejectedValueOnce(new DOMException('Request timed out', 'TimeoutError'));
    } else {
      fakeFetch.mockResolvedValueOnce(json({ choices: [{ message: { content: '{"translation":" "}' } }] }, status));
    }
    fakeFetch.mockResolvedValueOnce(json({ output_text: '{"translation":"Xin chào."}' }));
    const translate = () => request(app.getHttpServer()).post('/dictionary/translate').send({ text: `Hello ${status}` });
    await translate().expect(200, { translation: 'Xin chào.' });
    await translate().expect(200, { translation: 'Xin chào.' });
    expect(fakeFetch).toHaveBeenCalledTimes(2);
    const [url, init] = fakeFetch.mock.calls[1];
    expect(url).toContain('generativelanguage.googleapis.com');
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'backup' });
    expect(init?.headers).not.toHaveProperty('Authorization');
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

  it('uses Vilao alone for a contextual sense without accepting AI pronunciation', async () => {
    vilao.apiKey = 'primary';
    const res = await request(app.getHttpServer()).get('/dictionary').query({ word: 'book', context: 'Book a flight.' }).expect(200);
    expect(res.body).toMatchObject({ source: 'vilao', meaning: 'đặt trước', phonetic: '/bʊk/' });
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
