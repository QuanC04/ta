import { HttpStatus } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FetchFn } from '../../common/fetch.js';
import {
  INITIAL_PROMPT,
  WORKERS_AI_SECONDS_PER_AUDIO_SECOND,
  WorkersAiRecognizer,
  wordsFromWorkersAi,
} from './workers-ai.recognizer.js';

const result = {
  text: 'Hello? Hi, Clive.',
  segments: [
    {
      start: 0.5,
      end: 1.2,
      text: ' Hello?',
      words: [{ word: ' Hello?', start: 0.5, end: 1.2 }],
    },
    {
      start: 1.8,
      end: 3.1,
      text: ' Hi, Clive -',
      words: [
        { word: ' Hi,', start: 1.8, end: 2.1 },
        { word: ' Clive', start: 2.2, end: 2.9 },
        { word: ' -', start: 2.9, end: 3.1 },
      ],
    },
  ],
};

describe('wordsFromWorkersAi', () => {
  it('reads the words of every segment, trimmed, with their times', () => {
    expect(wordsFromWorkersAi(result)).toEqual([
      { text: 'Hello?', start: 0.5, end: 1.2 },
      { text: 'Hi,', start: 1.8, end: 2.1 },
      { text: 'Clive-', start: 2.2, end: 3.1 }, // lone punctuation joins the word before
    ]);
  });

  it('joins a word that does not start with a space to the word before, inside its segment', () => {
    const words = wordsFromWorkersAi({
      segments: [
        {
          start: 22.7,
          end: 26,
          text: ' Clarice is C-L-A. Uh-huh.',
          words: [
            { word: ' Clarice', start: 22.7, end: 23.2 },
            { word: ' is', start: 23.2, end: 23.4 },
            { word: ' C', start: 23.5, end: 23.7 },
            { word: '-L', start: 23.7, end: 23.9 },
            { word: '-A.', start: 23.9, end: 24.2 },
            { word: ' Uh', start: 25, end: 25.3 },
            { word: '-huh.', start: 25.3, end: 26 },
          ],
        },
        { start: 26.5, end: 27, text: 'Yes.', words: [{ word: 'Yes.', start: 26.5, end: 27 }] },
      ],
    });
    expect(words).toEqual([
      { text: 'Clarice', start: 22.7, end: 23.2 },
      { text: 'is', start: 23.2, end: 23.4 },
      { text: 'C-L-A.', start: 23.5, end: 24.2 },
      { text: 'Uh-huh.', start: 25, end: 26 },
      { text: 'Yes.', start: 26.5, end: 27 }, // the first word of a segment always starts a word
    ]);
  });

  it('ends a sentence left without a full stop when a capitalised segment follows a pause', () => {
    const words = wordsFromWorkersAi({
      segments: [
        { start: 0, end: 2, text: ' on your website', words: [{ word: ' website', start: 1.4, end: 2 }] },
        { start: 2.5, end: 3, text: ' And I was', words: [{ word: ' And', start: 2.5, end: 2.7 }] },
        { start: 3, end: 4, text: ' wondering', words: [{ word: ' wondering', start: 3, end: 4 }] },
      ],
    });
    expect(words.map((w) => w.text)).toEqual(['website.', 'And', 'wondering']);
  });

  it('refuses an answer of another shape', () => {
    expect(() => wordsFromWorkersAi({ segments: 'nope' })).toThrow('unexpected shape');
  });
});

describe('WorkersAiRecognizer', () => {
  let dir: string;
  let audioPath: string;
  const options = { accountId: 'acc123', token: 'secret-token', model: '@cf/openai/whisper-large-v3-turbo' };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'workers-ai-spec-'));
    audioPath = join(dir, 'audio.mp3');
    await writeFile(audioPath, Buffer.from('ID3 fake mp3'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const answer = (status: number, body: unknown) => vi.fn<FetchFn>(async () => new Response(JSON.stringify(body), { status }));

  it('sends the MP3 as base64 English audio and returns the words', async () => {
    const fetchFn = answer(200, { success: true, errors: [], messages: [], result });
    const recognizer = new WorkersAiRecognizer(options, fetchFn);

    const words = await recognizer.transcribe(audioPath, new AbortController().signal);

    expect(words).toHaveLength(3);
    const [url, init = {}] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/openai/whisper-large-v3-turbo');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({ language: 'en', initial_prompt: INITIAL_PROMPT, condition_on_previous_text: true });
    expect(Buffer.from(String(body.audio), 'base64').toString()).toBe('ID3 fake mp3');
    expect(recognizer.model).toBe('@cf/openai/whisper-large-v3-turbo');
    expect(recognizer.secondsPerAudioSecond).toBe(WORKERS_AI_SECONDS_PER_AUDIO_SECOND);
    await expect(recognizer.installed()).resolves.toBe(true);
  });

  it('fails with what Cloudflare said', async () => {
    const recognizer = new WorkersAiRecognizer(
      options,
      answer(400, { success: false, errors: [{ code: 5006, message: 'Error: invalid audio' }], result: null }),
    );

    await expect(recognizer.transcribe(audioPath, new AbortController().signal)).rejects.toThrow(
      'Workers AI answered 400: 5006 Error: invalid audio',
    );
  });

  it('answers 429 when the rate or daily limit is reached', async () => {
    const recognizer = new WorkersAiRecognizer(options, answer(429, { success: false, errors: [] }));

    await expect(recognizer.transcribe(audioPath, new AbortController().signal)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
  });

  it('stops when the browser gives up', async () => {
    const abort = new AbortController();
    const fetchFn = vi.fn<FetchFn>(async (_url, init) => {
      abort.abort();
      init?.signal?.throwIfAborted();
      return new Response('{}');
    });

    await expect(new WorkersAiRecognizer(options, fetchFn).transcribe(audioPath, abort.signal)).rejects.toThrow();
  });
});
