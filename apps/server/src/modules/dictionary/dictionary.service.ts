import { BadGatewayException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { AiOperation, DictionaryAiClient } from './dictionary-ai.client.js';
import { FreeDictionaryClient } from './free-dictionary.client.js';
import { GeminiClient } from './gemini.client.js';
import { VilaoClient } from './vilao.client.js';
import type { WordInfo } from './word-info.js';

/** Looked-up words kept in memory; the oldest is dropped first. */
const CACHE_SIZE = 500;

@Injectable()
export class DictionaryService {
  private readonly logger = new Logger(DictionaryService.name);
  private readonly cache = new Map<string, WordInfo>();
  private readonly translations = new Map<string, string>();

  constructor(
    private readonly free: FreeDictionaryClient,
    private readonly vilao: VilaoClient,
    private readonly gemini: GeminiClient,
  ) {}

  /** The free dictionary always supplies the pronunciation, even on an AI hit. */
  async lookup(rawWord: string, context = ''): Promise<WordInfo> {
    const word = rawWord.trim().replace(/\s+/g, ' ');
    const key = `${word.toLowerCase()}|${context.trim()}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const [phonetic, ai] = await Promise.all([
      this.free.phonetic(word),
      this.askAi('lookup', (client) => client.lookup(word, context.trim())),
    ]);
    const sense = ai?.value ?? (await this.free.sense(word));
    if (!phonetic && !sense) throw new NotFoundException('Word not found in the dictionary');

    const info: WordInfo = {
      word,
      phonetic,
      partOfSpeech: sense?.partOfSpeech ?? '',
      meaning: sense?.meaning ?? '',
      example: sense?.example ?? '',
      synonyms: sense?.synonyms ?? [],
      source: ai?.source ?? 'dictionary',
    };
    // Don't cache a degraded dictionary-only answer after a provider failure.
    if (ai || (!this.vilao.enabled && !this.gemini.enabled)) this.remember(key, info);
    return info;
  }

  async translate(text: string): Promise<{ translation: string }> {
    if (!this.vilao.enabled && !this.gemini.enabled) throw new ServiceUnavailableException('Translation is not configured');
    const cached = this.translations.get(text);
    if (cached) return { translation: cached };
    const ai = await this.askAi('translation', (client) => client.translate(text));
    if (!ai) throw new BadGatewayException('Translation failed');
    this.translations.set(text, ai.value);
    if (this.translations.size > CACHE_SIZE) this.translations.delete(this.translations.keys().next().value as string);
    return { translation: ai.value };
  }

  /** Try each configured provider once. Only send data to Gemini if Vilao can't answer. */
  private async askAi<T>(operation: AiOperation, run: (client: DictionaryAiClient) => Promise<T>) {
    const providers = [['vilao', this.vilao], ['gemini', this.gemini]] as const;
    for (const [source, client] of providers) {
      if (!client.enabled) continue;
      try {
        return { source, value: await run(client) };
      } catch (error) {
        // Upstream messages may contain credentials or user input.
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        this.logger.warn(`${source} ${operation} ${timedOut ? 'timed out' : 'failed'}`);
      }
    }
    return null;
  }

  private remember(key: string, info: WordInfo): void {
    this.cache.set(key, info);
    if (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value as string);
  }
}
