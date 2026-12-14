import { basename } from 'node:path';
import { z } from 'zod';
import type { TimedWord } from './align.js';

const tokenSchema = z.object({
  text: z.string(),
  offsets: z.object({ from: z.number(), to: z.number() }).optional(),
  /** Token time from DTW in 1/100 s; -1 when not computed. */
  t_dtw: z.number().optional(),
});

const whisperJsonSchema = z.object({
  transcription: z.array(
    z.object({
      text: z.string().default(''),
      offsets: z.object({ from: z.number(), to: z.number() }).optional(),
      tokens: z.array(tokenSchema).default([]),
    }),
  ),
});

export const HAS_WORD_CHARACTER = /[\p{L}\p{N}]/u;
/** Symbols said before a word: " £" + "950" is one word, "£950". */
const LEADING_SYMBOL = /^[£$€¥#"“‘'([]+$/;
export const ENDS_WITH_PUNCTUATION = /[.?!,;:…]["”')\]]*$/;
/**
 * Silence between two segments that ends a sentence Whisper left without a full stop, when the
 * next segment starts with a capital ("…on your website" / "And was wondering…"). A segment
 * that goes on with the same sentence follows with no gap and starts in lower case.
 */
export const SEGMENT_SENTENCE_GAP_SEC = 0.3;

/**
 * Words from `whisper-cli --output-json-full`. A token starting with a space starts a new word
 * (" List" + "ening"); punctuation joins the word before it, and a currency sign or opening
 * quote joins the word after it; special tokens ("[_BEG_]", "[_TT_988]") are skipped. A word
 * starts at its first token's DTW time when there is one, else at the token's offset; it ends
 * where its last token ends.
 */
export function wordsFromWhisperJson(body: unknown): TimedWord[] {
  const parsed = whisperJsonSchema.safeParse(body);
  if (!parsed.success) throw new Error('Whisper output has an unexpected shape');
  const words: TimedWord[] = [];
  let previous: { last: TimedWord | undefined; endSec: number } | null = null;
  for (const segment of parsed.data.transcription) {
    const last = words[words.length - 1];
    if (previous?.last && previous.last === last && segment.offsets && !ENDS_WITH_PUNCTUATION.test(last.text)) {
      const gap = segment.offsets.from / 1000 - previous.endSec;
      if (gap >= SEGMENT_SENTENCE_GAP_SEC && /^\s*\p{Lu}/u.test(segment.text)) last.text += '.';
    }
    let current: TimedWord | null = null;
    /** Symbols waiting for the word they belong to ("£"), and when the first was said. */
    let prefix = '';
    let prefixStart = 0;
    for (const token of segment.tokens) {
      if (token.text.startsWith('[_') || !token.offsets) continue;
      const end = token.offsets.to / 1000;
      const dtw = token.t_dtw ?? -1;
      const start = dtw >= 0 ? dtw / 100 : token.offsets.from / 1000;
      const spaced = token.text.startsWith(' ');
      const text = token.text.trim();

      if (!HAS_WORD_CHARACTER.test(token.text)) {
        if (spaced && LEADING_SYMBOL.test(text)) {
          if (!prefix) prefixStart = start;
          prefix += text;
        } else if (current && !prefix) {
          // "you" + "?" is "you?"; punctuation on its own (" -") only extends the word before.
          if (!spaced) current.text += token.text;
          current.end = Math.max(current.end, end);
        }
        continue;
      }
      if (current && !prefix && !spaced) {
        current.text += token.text;
        current.end = Math.max(current.end, end);
        continue;
      }
      const wordStart = prefix ? prefixStart : start;
      // The DTW time can fall after the token's own end offset: never end before the start.
      current = { text: prefix + text, start: wordStart, end: Math.max(wordStart, end) };
      prefix = '';
      words.push(current);
    }
    previous = { last: words[words.length - 1], endSec: (segment.offsets?.to ?? 0) / 1000 };
  }
  return words;
}

/** Model names whisper.cpp knows the alignment heads of (its `-dtw` presets). */
const DTW_PRESETS = new Set([
  'tiny', 'tiny.en', 'base', 'base.en', 'small', 'small.en', 'medium', 'medium.en',
  'large.v1', 'large.v2', 'large.v3', 'large.v3.turbo',
]);

/** "whisper/ggml-base.en-q5_1.bin" -> "base.en": the `-dtw` preset of a model file, or null. */
export function dtwPreset(modelPath: string): string | null {
  const name = basename(modelPath)
    .replace(/\.bin$/i, '')
    .replace(/^ggml-/, '')
    .replace(/-q\d+_\d+$/, '')
    .replace(/^large-/, 'large.')
    .replace(/-turbo$/, '.turbo');
  return DTW_PRESETS.has(name) ? name : null;
}
