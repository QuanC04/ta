import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { FETCH, type FetchFn } from '../../common/fetch.js';
import { DictionaryAiClient } from './dictionary-ai.client.js';

/** Gemini Interactions API (https://aistudio.google.com/api-reference/interactions-api). */
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const TIMEOUT_MS = 15_000;

export const GEMINI_OPTIONS = Symbol('GEMINI_OPTIONS');

export interface GeminiOptions {
  /** An empty key disables Gemini. */
  apiKey: string;
  model: string;
}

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
export class GeminiClient extends DictionaryAiClient {
  constructor(
    @Inject(FETCH) private readonly fetchFn: FetchFn,
    @Inject(GEMINI_OPTIONS) private readonly options: GeminiOptions,
  ) {
    super();
  }

  get enabled(): boolean {
    return this.options.apiKey !== '';
  }

  protected async generate(instruction: string, input: string, schema: object): Promise<unknown> {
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
        system_instruction: instruction,
        input,
        response_format: { type: 'text', mime_type: 'application/json', schema },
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
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error('Gemini did not answer with JSON');
    }
  }
}
