import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { FETCH, type FetchFn } from '../common/fetch.js';
import { joinPhonetics, pickPhonetic, type Pronunciation, slashed } from './phonetic.js';
import { cleanSense, isEmptySense, MAX_SYNONYMS, type WordSense } from './word-info.js';

/** Free Dictionary API (Wiktionary data): IPA, parts of speech, examples. No key. */
const FREE_DICTIONARY_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
/** Datamuse: phrases ("fix up"), American IPA and words with a similar meaning. No key. */
const DATAMUSE_URL = 'https://api.datamuse.com/words';
const TIMEOUT_MS = 8_000;
/** Recent answers kept so one lookup does not fetch the same word twice. */
const MEMO_SIZE = 200;

const entriesSchema = z.array(
  z.object({
    phonetic: z.string().optional(),
    phonetics: z.array(z.object({ text: z.string().optional(), audio: z.string().optional() })).default([]),
    meanings: z
      .array(
        z.object({
          partOfSpeech: z.string().default(''),
          synonyms: z.array(z.string()).default([]),
          definitions: z
            .array(z.object({ example: z.string().optional(), synonyms: z.array(z.string()).default([]) }))
            .default([]),
        }),
      )
      .default([]),
  }),
);
type Entry = z.infer<typeof entriesSchema>[number];

const datamuseSchema = z.array(z.object({ word: z.string(), tags: z.array(z.string()).default([]) }));
type DatamuseWord = z.infer<typeof datamuseSchema>[number];

const DATAMUSE_PARTS: Record<string, string> = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' };

function pronunciations(entries: readonly Entry[]): Pronunciation[] {
  return entries.flatMap((e) => [
    ...e.phonetics.map((p) => ({ text: p.text ?? '', audio: p.audio ?? '' })),
    { text: e.phonetic ?? '', audio: '' },
  ]);
}

/** First letters that mark forms of one word: "inquire", "inquired", "inquiring". */
const STEM_LENGTH = 5;
const stem = (s: string) => (s.length >= STEM_LENGTH ? s.slice(0, STEM_LENGTH) : s);

/**
 * Drops candidates that only repeat the word ("booklet" for "book") or another form of a word
 * already kept ("enquiry", "inquiring" after "inquire").
 */
export function distinctWords(word: string, candidates: readonly string[]): string[] {
  const own = word.trim().toLowerCase();
  const kept: string[] = [];
  const stems = new Set(own.length >= STEM_LENGTH ? [stem(own)] : []);
  for (const candidate of candidates) {
    const c = candidate.trim().toLowerCase();
    if (!c || c.includes(own) || own.includes(c)) continue;
    if (c.length >= STEM_LENGTH && stems.has(stem(c))) continue;
    if (kept.some((k) => k.toLowerCase() === c)) continue;
    kept.push(candidate.trim());
    if (c.length >= STEM_LENGTH) stems.add(stem(c));
    if (kept.length === MAX_SYNONYMS) break;
  }
  return kept;
}

/** A small memo of in-flight and recent requests, oldest dropped first. */
class Memo<T> {
  private readonly items = new Map<string, Promise<T>>();
  get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.items.get(key);
    if (hit) return hit;
    const value = load();
    this.items.set(key, value);
    // A failed request is not remembered.
    value.catch(() => this.items.delete(key));
    if (this.items.size > MEMO_SIZE) this.items.delete(this.items.keys().next().value as string);
    return value;
  }
}

@Injectable()
export class FreeDictionaryClient {
  private readonly logger = new Logger(FreeDictionaryClient.name);
  private readonly entriesMemo = new Memo<Entry[]>();
  private readonly spellingMemo = new Memo<DatamuseWord | null>();

  constructor(@Inject(FETCH) private readonly fetchFn: FetchFn) {}

  /**
   * IPA between slashes, from the dictionary only: the whole word or phrase, else each word
   * looked up and joined ("fix" + "up"), else Datamuse's American IPA; '' when none has it.
   */
  async phonetic(word: string): Promise<string> {
    const whole = pickPhonetic(pronunciations(await this.quiet(this.entries(word), [])));
    if (whole) return whole;
    const parts = word.split(' ');
    if (parts.length > 1) {
      const joined = joinPhonetics(await Promise.all(parts.map((p) => this.phonetic(p))));
      if (joined) return joined;
    }
    const ipa = (await this.quiet(this.spelling(word), null))?.tags.find((t) => t.startsWith('ipa_pron:'));
    // Datamuse writes the "dark l" of American English; learners' dictionaries write l.
    return ipa ? slashed(ipa.slice('ipa_pron:'.length).replace(/ɫ/g, 'l')) : '';
  }

  /** Part of speech, an example and synonyms when Gemini is not available; null when unknown. */
  async sense(word: string): Promise<WordSense | null> {
    const [entries, spelling, similar] = await Promise.all([
      this.quiet(this.entries(word), []),
      this.quiet(this.spelling(word), null),
      this.quiet(this.datamuse({ ml: word, max: '20' }), []),
    ]);
    const meanings = entries.flatMap((e) => e.meanings);
    // The first meaning with an example, so the part of speech and the example agree.
    const meaning = meanings.find((m) => m.definitions.some((d) => d.example)) ?? meanings[0];

    let partOfSpeech = meaning?.partOfSpeech ?? '';
    if (!partOfSpeech) {
      const tag = spelling?.tags.find((t) => t in DATAMUSE_PARTS);
      partOfSpeech = tag ? DATAMUSE_PARTS[tag] : '';
      if (partOfSpeech === 'verb' && word.includes(' ')) partOfSpeech = 'phrasal verb';
    }

    const fromDictionary = meaning ? [...meaning.synonyms, ...meaning.definitions.flatMap((d) => d.synonyms)] : [];
    // Datamuse marks true synonyms with "syn"; the rest only mean something close.
    const marked = similar.filter((w) => w.tags.includes('syn')).map((w) => w.word);
    const close = similar.filter((w) => !w.tags.includes('syn')).map((w) => w.word);
    const synonyms = distinctWords(word, [...fromDictionary, ...marked, ...close]);

    const sense = cleanSense(word, {
      partOfSpeech,
      meaning: '',
      example: meaning?.definitions.find((d) => d.example)?.example ?? '',
      synonyms,
    });
    return isEmptySense(sense) ? null : sense;
  }

  /** One source being down should not lose what the others found. */
  private quiet<T>(request: Promise<T>, fallback: T): Promise<T> {
    return request.catch((error: unknown) => {
      this.logger.warn(`Dictionary request failed: ${error instanceof Error ? error.message : String(error)}`);
      return fallback;
    });
  }

  /** Free Dictionary entries; [] when the word is not there (404). */
  private entries(word: string): Promise<Entry[]> {
    return this.entriesMemo.get(word.toLowerCase(), async () => {
      const res = await this.fetchFn(`${FREE_DICTIONARY_URL}${encodeURIComponent(word.toLowerCase())}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`Free Dictionary responded ${res.status}`);
      const parsed = entriesSchema.safeParse(await res.json());
      return parsed.success ? parsed.data : [];
    });
  }

  /** Datamuse's entry for exactly this spelling, with its parts of speech and IPA. */
  private spelling(word: string): Promise<DatamuseWord | null> {
    return this.spellingMemo.get(word.toLowerCase(), async () => {
      const [first] = await this.datamuse({ sp: word, md: 'pr', ipa: '1', max: '1' });
      return first && first.word.toLowerCase() === word.toLowerCase() ? first : null;
    });
  }

  private async datamuse(params: Record<string, string>): Promise<DatamuseWord[]> {
    const res = await this.fetchFn(`${DATAMUSE_URL}?${new URLSearchParams(params)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Datamuse responded ${res.status}`);
    const parsed = datamuseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : [];
  }
}
