import { BadGatewayException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { FreeDictionaryClient } from './free-dictionary.client.js';
import { GeminiClient } from './gemini.client.js';
import type { WordInfo, WordSense } from './word-info.js';

/** Looked-up words kept in memory; the oldest is dropped first. */
const CACHE_SIZE = 500;

@Injectable()
export class DictionaryService {
  private readonly logger = new Logger(DictionaryService.name);
  private readonly cache = new Map<string, WordInfo>();
  private readonly translations = new Map<string, string>();

  constructor(
    private readonly free: FreeDictionaryClient,
    private readonly gemini: GeminiClient,
  ) {}

  /**
   * Pronunciation from the dictionary only; part of speech, Vietnamese meaning, example and
   * synonyms from Gemini, or from the free dictionary when Gemini is off or fails.
   * `context` is the sentence the word came from, so Gemini picks the meaning used there.
   */
  async lookup(rawWord: string, context = ''): Promise<WordInfo> {
    const word = rawWord.trim().replace(/\s+/g, ' ');
    const key = `${word.toLowerCase()}|${context.trim()}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const [phonetic, fromGemini] = await Promise.all([
      this.free.phonetic(word),
      this.gemini.enabled ? this.askGemini(word, context.trim()) : Promise.resolve(null),
    ]);
    const sense: WordSense | null = fromGemini ?? (await this.free.sense(word));
    if (!phonetic && !sense) throw new NotFoundException('Word not found in the dictionary');

    const info: WordInfo = {
      word,
      phonetic,
      partOfSpeech: sense?.partOfSpeech ?? '',
      meaning: sense?.meaning ?? '',
      example: sense?.example ?? '',
      synonyms: sense?.synonyms ?? [],
      source: fromGemini ? 'gemini' : 'dictionary',
    };
    // A fallback after a Gemini failure (quota, network) is not kept, so a later lookup retries Gemini.
    if (fromGemini || !this.gemini.enabled) this.remember(key, info);
    return info;
  }

  async translate(text: string): Promise<{ translation: string }> {
    if (!this.gemini.enabled) throw new ServiceUnavailableException('Translation is not configured');
    const cached = this.translations.get(text);
    if (cached) return { translation: cached };
    try {
      const translation = await this.gemini.translate(text);
      this.translations.set(text, translation);
      if (this.translations.size > CACHE_SIZE) this.translations.delete(this.translations.keys().next().value as string);
      return { translation };
    } catch {
      throw new BadGatewayException('Translation failed');
    }
  }

  private async askGemini(word: string, context: string): Promise<WordSense | null> {
    try {
      return await this.gemini.lookup(word, context);
    } catch (error) {
      this.logger.warn(
        `Gemini lookup failed, using the free dictionary: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private remember(key: string, info: WordInfo): void {
    this.cache.set(key, info);
    if (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value as string);
  }
}
