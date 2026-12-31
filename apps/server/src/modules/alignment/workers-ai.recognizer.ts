import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { FETCH, type FetchFn } from '../../common/fetch.js';
import type { TimedWord } from './align.js';
import { SpeechRecognizer } from './speech-recognizer.js';
import { ENDS_WITH_PUNCTUATION, HAS_WORD_CHARACTER, SEGMENT_SENTENCE_GAP_SEC } from './whisper-json.js';

export const WORKERS_AI_OPTIONS = Symbol('WORKERS_AI_OPTIONS');

export interface WorkersAiOptions {
  accountId: string;
  /** API token with Workers AI Read and Edit. */
  token: string;
  /** e.g. @cf/openai/whisper-large-v3-turbo, which gives each word its times. */
  model: string;
}

/** A punctuated start, so Whisper writes sentences with capitals and full stops. */
export const INITIAL_PROMPT = "Hello, and welcome. Today we will listen to a conversation. OK? Let's begin.";

/** A track of a few minutes comes back in seconds; past this something is wrong. */
export const WORKERS_AI_TIMEOUT_MS = 5 * 60_000;

/** whisper-large-v3-turbo, MP3 sent whole: a 4:19 track took 20-28 s, a 3:41 track 26 s. */
export const WORKERS_AI_SECONDS_PER_AUDIO_SECOND = 0.11;

const wordSchema = z.object({ word: z.string(), start: z.number(), end: z.number() });
const resultSchema = z.object({
  segments: z
    .array(
      z.object({
        start: z.number(),
        end: z.number(),
        text: z.string().default(''),
        words: z.array(wordSchema).default([]),
      }),
    )
    .default([]),
});
const envelopeSchema = z.object({
  success: z.boolean().optional(),
  errors: z.array(z.object({ code: z.number().optional(), message: z.string().optional() })).default([]),
  result: z.unknown().optional(),
});

/**
 * Words from the result of @cf/openai/whisper-large-v3-turbo (`segments[].words[]`, times in
 * seconds). A word starts with a space; one that does not goes on with the word before it inside
 * its segment (" C" + "-L" + "-A" is "C-L-A", " Uh" + "-huh." is "Uh-huh."), and punctuation that
 * came as a word of its own joins the word before it. A segment that ends without punctuation,
 * followed after a pause by one that starts with a capital, ends a sentence (the same rule as for
 * whisper.cpp).
 */
export function wordsFromWorkersAi(result: unknown): TimedWord[] {
  const parsed = resultSchema.safeParse(result);
  if (!parsed.success) throw new Error('Workers AI output has an unexpected shape');
  const words: TimedWord[] = [];
  let previousEnd: number | null = null;
  for (const segment of parsed.data.segments) {
    const last = words[words.length - 1];
    if (
      last &&
      previousEnd !== null &&
      !ENDS_WITH_PUNCTUATION.test(last.text) &&
      segment.start - previousEnd >= SEGMENT_SENTENCE_GAP_SEC &&
      /^\s*\p{Lu}/u.test(segment.text)
    ) {
      last.text += '.';
    }
    segment.words.forEach(({ word, start, end }, index) => {
      const text = word.trim();
      if (!text) return;
      const previous = words[words.length - 1];
      const goesOn = index > 0 && !/^\s/.test(word);
      if (!HAS_WORD_CHARACTER.test(text) || goesOn) {
        if (previous) {
          previous.text += text;
          previous.end = Math.max(previous.end, end);
        }
        return;
      }
      words.push({ text, start, end: Math.max(start, end) });
    });
    previousEnd = segment.end;
  }
  return words;
}

/** Sends the MP3 to Cloudflare Workers AI (Whisper on Cloudflare's GPUs) and returns the words it heard. */
@Injectable()
export class WorkersAiRecognizer extends SpeechRecognizer {
  readonly secondsPerAudioSecond = WORKERS_AI_SECONDS_PER_AUDIO_SECOND;

  constructor(
    @Inject(WORKERS_AI_OPTIONS) private readonly options: WorkersAiOptions,
    @Inject(FETCH) private readonly fetchFn: FetchFn,
  ) {
    super();
  }

  get model(): string {
    return this.options.model;
  }

  async installed(): Promise<boolean> {
    return true;
  }

  async transcribe(audioPath: string, signal: AbortSignal): Promise<TimedWord[]> {
    const audio = (await readFile(audioPath)).toString('base64');
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.options.accountId)}/ai/run/${this.options.model}`;
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.options.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio,
        language: 'en',
        // A punctuated prompt, carried on by the text heard before: without it, 16 of 30 windows of a
        // 4-minute track came back in lower case with no punctuation at all ("hello good moves
        // accommodation agency ben speaking"); with it none did. Each window on its own (as
        // whisper.cpp's --max-context 0) still left 15 of 47 so.
        initial_prompt: INITIAL_PROMPT,
        condition_on_previous_text: true,
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(WORKERS_AI_TIMEOUT_MS)]),
    });
    const envelope = envelopeSchema.safeParse(await res.json().catch(() => null));
    const errors = envelope.success ? envelope.data.errors.map((e) => `${e.code ?? ''} ${e.message ?? ''}`.trim()) : [];
    if (res.status === 429) {
      throw new HttpException(
        'Workers AI limit reached (requests per minute or the daily free allocation): try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!res.ok || !envelope.success || envelope.data.success === false) {
      throw new Error(`Workers AI answered ${res.status}: ${errors.join('; ') || 'no details'}`);
    }
    return wordsFromWorkersAi(envelope.data.result);
  }
}
