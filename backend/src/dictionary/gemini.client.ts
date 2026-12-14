import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { FETCH, type FetchFn } from '../common/fetch.js';
import { cleanSense, MAX_SYNONYMS, type WordSense } from './word-info.js';

/** Gemini Interactions API (https://aistudio.google.com/api-reference/interactions-api). */
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const TIMEOUT_MS = 15_000;

export const GEMINI_OPTIONS = Symbol('GEMINI_OPTIONS');

export interface GeminiOptions {
  /** '' turns Gemini off: lookups then use the free dictionary only. */
  apiKey: string;
  model: string;
}

/** No pronunciation: it always comes from the dictionary. */
const WORD_SCHEMA = {
  type: 'object',
  properties: {
    partOfSpeech: { type: 'string' },
    meaning: { type: 'string' },
    example: { type: 'string' },
    synonyms: { type: 'array', items: { type: 'string' }, maxItems: MAX_SYNONYMS },
  },
  required: ['partOfSpeech', 'meaning', 'example', 'synonyms'],
};

const INSTRUCTION = [
  'You are an English-Vietnamese learner dictionary.',
  'For the English word or phrase, and the sentence it came from when one is given, return:',
  'partOfSpeech: in English (noun, verb, phrasal verb, adjective, adverb, idiom...), the one used in the sentence;',
  'meaning: the short Vietnamese meaning that fits the sentence (a few words);',
  'example: one natural example sentence at B1 level, different from the given sentence;',
  `synonyms: up to ${MAX_SYNONYMS} English words or phrases with the same meaning.`,
  'Use "" (or an empty list) when unsure.',
].join('\n');

const senseSchema = z.object({
  partOfSpeech: z.string().default(''),
  meaning: z.string().default(''),
  example: z.string().default(''),
  synonyms: z.array(z.string()).default([]),
});

const textBlock = z.object({ type: z.string().optional(), text: z.string().optional() });
const interactionSchema = z.object({
  status: z.string().optional(),
  output_text: z.string().optional(),
  steps: z.array(z.object({ type: z.string().optional(), content: z.array(textBlock).default([]) })).default([]),
  outputs: z.array(textBlock).default([]),
  errors: z.array(z.object({ message: z.string().optional() })).default([]),
});

/** The model's text: `output_text` when present, else the text blocks of its output steps. */
export function outputText(body: unknown): string {
  const parsed = interactionSchema.safeParse(body);
  if (!parsed.success) return '';
  const { output_text, steps, outputs } = parsed.data;
  if (output_text) return output_text;
  const fromSteps = steps
    .filter((s) => s.type === 'model_output')
    .flatMap((s) => s.content)
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('');
  if (fromSteps) return fromSteps;
  return outputs
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('');
}

@Injectable()
export class GeminiClient {
  constructor(
    @Inject(FETCH) private readonly fetchFn: FetchFn,
    @Inject(GEMINI_OPTIONS) private readonly options: GeminiOptions,
  ) {}

  get enabled(): boolean {
    return this.options.apiKey !== '';
  }

  /** Part of speech, Vietnamese meaning, example and synonyms; throws when Gemini fails. */
  async lookup(word: string, context: string): Promise<WordSense> {
    const res = await this.fetchFn(INTERACTIONS_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'x-goog-api-key': this.options.apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify({
        model: this.options.model,
        store: false,
        system_instruction: INSTRUCTION,
        input: context ? `Word: ${word}\nSentence: ${context}` : `Word: ${word}`,
        response_format: { type: 'text', mime_type: 'application/json', schema: WORD_SCHEMA },
        generation_config: { thinking_level: 'low' },
      }),
    });
    // The key is never part of an error message.
    if (!res.ok) throw new Error(`Gemini responded ${res.status}`);
    const body: unknown = await res.json();
    const failed = interactionSchema.safeParse(body);
    if (failed.success && failed.data.status === 'failed') {
      throw new Error(`Gemini failed: ${failed.data.errors.map((e) => e.message).join('; ') || 'no reason given'}`);
    }
    const text = outputText(body);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Gemini did not answer with JSON');
    }
    const sense = senseSchema.safeParse(json);
    if (!sense.success) throw new Error('Gemini answered with an unexpected shape');
    return cleanSense(word, sense.data);
  }
}
