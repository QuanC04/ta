import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { FETCH, type FetchFn } from '../../common/fetch.js';
import { type AiOperation, DictionaryAiClient } from './dictionary-ai.client.js';

export const VILAO_OPTIONS = Symbol('VILAO_OPTIONS');
export interface VilaoOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
}

// Non-streaming translations can take longer than the automatic word lookup budget.
const TIMEOUT_MS: Record<AiOperation, number> = { lookup: 15_000, translation: 45_000 };
const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().trim().min(1) }) })).nonempty(),
});

/** OpenAI-compatible endpoint shown on the user's Vilao API Keys page. */
@Injectable()
export class VilaoClient extends DictionaryAiClient {
  constructor(
    @Inject(FETCH) private readonly fetchFn: FetchFn,
    @Inject(VILAO_OPTIONS) private readonly options: VilaoOptions,
  ) {
    super();
  }

  get enabled(): boolean {
    return Boolean(this.options.apiKey && this.options.baseUrl);
  }

  protected async generate(instruction: string, input: string, schema: object, operation: AiOperation): Promise<unknown> {
    const base = this.options.baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
    const res = await this.fetchFn(`${base}/v1/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS[operation]),
      headers: { Authorization: `Bearer ${this.options.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.options.model,
        stream: false,
        messages: [
          { role: 'system', content: `${instruction}\nReturn only a JSON object matching this schema: ${JSON.stringify(schema)}` },
          { role: 'user', content: input },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Vilao responded ${res.status}`);
    const { choices } = completion.parse(await res.json());
    const text = choices[0].message.content.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    return JSON.parse(text) as unknown;
  }
}
