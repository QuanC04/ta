/** Word-by-word comparison of what the learner typed with the transcript line. */

import type { DictationLineResult, TrackDictation } from "./api";

/** `index` is the word's place in the line (as listed by `expectedWords`). */
export type WordResult =
  | { kind: "ok"; word: string; index: number; typedCount?: number }
  /** typed `typed` where the text says `word` */
  | { kind: "wrong"; word: string; typed: string; index: number }
  | { kind: "missing"; word: string; index: number }
  | { kind: "extra"; typed: string };

export interface DictationResult {
  words: WordResult[];
  correct: number;
  total: number;
  /** 0-100 */
  score: number;
}

const units = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const teens = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const numberWords = new Map<string, string>();
[...units, ...teens].forEach((word, i) => numberWords.set(word, String(i)));
tens.forEach((ten, i) => {
  const base = (i + 2) * 10;
  numberWords.set(ten, String(base));
  units.forEach((unit, j) => {
    if (j) numberWords.set(`${ten}-${unit}`, String(base + j));
  });
});

/** Words as displayed (with punctuation) and the form they are compared in. */
function words(text: string) {
  const tokens = Array.from(text.matchAll(/\S+/g), ({ 0: shown, index }) => {
    const lower = shown.toLowerCase().replace(/[’‘]/g, "'");
    const spelling = lower.replace(/^[("“]+|[.,!?:;)"”]+$/g, "");
    // Preserve decimal points, signs and ranges instead of turning e.g. 2.4 into 24.
    const key = numberWords.get(spelling) ?? (/\d/.test(spelling)
      ? spelling.replace(/^[£$€]|%$/g, "").replace(/,(?=\d{3}\b)/g, "")
      : lower.replace(/[^a-z0-9']/g, ""));
    return { index, shown, key, spelling, pair: undefined as string | undefined };
  }).filter((w) => w.key);
  for (let i = 0; i + 1 < tokens.length; i++) {
    const word = tokens[i];
    if (tens.includes(word.spelling) && !/[,.;:!?]$/.test(word.shown)) {
      word.pair = numberWords.get(`${word.spelling}-${tokens[i + 1].spelling}`);
    }
  }
  return tokens;
}

/**
 * Longest common subsequence of words, then a walk back that pairs a missing word with
 * an extra typed word at the same place as one "wrong" word (a misspelling).
 */
export function compareDictation(expected: string, typed: string): DictationResult {
  const a = words(expected);
  const b = words(typed);
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      let best = Math.max(lcs[i + 1][j], lcs[i][j + 1]);
      if (a[i].key === b[j].key) best = Math.max(best, 1 + lcs[i + 1][j + 1]);
      // "twenty four" ↔ "24": score each original transcript word, including after a hint.
      if (a[i].pair === b[j].key) best = Math.max(best, 2 + lcs[i + 2][j + 1]);
      if (a[i].key === b[j].pair) best = Math.max(best, 1 + lcs[i + 1][j + 2]);
      lcs[i][j] = best;
    }
  }

  const result: WordResult[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].pair === b[j].key && lcs[i][j] === 2 + lcs[i + 2][j + 1]) {
      result.push({ kind: "ok", word: a[i].shown, index: i });
      result.push({ kind: "ok", word: a[i + 1].shown, index: i + 1, typedCount: 0 });
      i += 2;
      j++;
    } else if (i < a.length && j < b.length && a[i].key === b[j].pair && lcs[i][j] === 1 + lcs[i + 1][j + 2]) {
      result.push({ kind: "ok", word: a[i].shown, index: i, typedCount: 2 });
      i++;
      j += 2;
    } else if (i < a.length && j < b.length && a[i].key === b[j].key && lcs[i][j] === 1 + lcs[i + 1][j + 1]) {
      result.push({ kind: "ok", word: a[i].shown, index: i });
      i++;
      j++;
    } else if (i < a.length && j < b.length && lcs[i + 1][j + 1] === lcs[i][j]) {
      // Skipping one word on each side loses nothing: treat it as a misspelling.
      result.push({ kind: "wrong", word: a[i].shown, typed: b[j].shown, index: i });
      i++;
      j++;
    } else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) {
      result.push({ kind: "extra", typed: b[j].shown });
      j++;
    } else {
      result.push({ kind: "missing", word: a[i].shown, index: i });
      i++;
    }
  }

  const correct = result.filter((w) => w.kind === "ok").length;
  return { words: result, correct, total: a.length, score: a.length ? Math.round((correct / a.length) * 100) : 0 };
}

/** The words of a line as shown (with punctuation), in the order `compareDictation` counts them. */
export function expectedWords(text: string): string[] {
  return words(text).map((w) => w.shown);
}

/** Use the comparison's alignment so repeated words and punctuation keep their positions. */
export function editDictation(typed: string, comparison: DictationResult, at: number) {
  const entry = comparison.words[at];
  if (!entry || entry.kind === "ok") return null;
  const offset = comparison.words.slice(0, at).reduce((sum, w) => {
    if (w.kind === "missing") return sum;
    return sum + (w.kind === "ok" ? w.typedCount ?? 1 : 1);
  }, 0);
  const token = words(typed)[offset];
  const start = token?.index ?? typed.length;
  const end = start + (entry.kind === "missing" ? 0 : token?.shown.length ?? 0);
  const left = typed.slice(0, start);
  const right = typed.slice(end);
  if (entry.kind === "extra") {
    return { text: left + right.trimStart(), caret: start, hint: null };
  }
  const prefix = left + (/\S$/.test(left) ? " " : "") + entry.word;
  return { text: prefix + (/^\S/.test(right) ? " " : "") + right, caret: prefix.length, hint: entry.index };
}

/** "I'd" → "*'*", "room." → "****.": letters and digits hidden, punctuation kept. */
export function maskWord(word: string): string {
  return word.replace(/[A-Za-z0-9\u00C0-\u024F]/g, "*");
}

/** Every word typed right, nothing extra. */
export function isPerfect(result: DictationResult): boolean {
  return result.total > 0 && result.correct === result.total && result.words.every((w) => w.kind === "ok");
}

/**
 * Count words typed right without help before combining parts of a saved line. A word opened
 * by a hint never counts; once the answer was shown, only the words typed right before count.
 */
export function ownWordCount(
  correct: ReadonlySet<number>,
  hinted: ReadonlySet<number>,
  beforeAnswer: ReadonlySet<number> | null,
  from = 0,
  until = Infinity,
): number {
  const known = beforeAnswer ?? correct;
  let own = 0;
  for (const i of known) if (i >= from && i < until && !hinted.has(i)) own++;
  return own;
}

/** `results` after one more try at a line, as the server will count it (the last try decides). */
export function withAttempt(results: TrackDictation, position: number, score: number): TrackDictation {
  const old = results.results.find((r) => r.position === position);
  const line: DictationLineResult = old
    ? { position, attempts: old.attempts + 1, lastScore: score, bestScore: Math.max(old.bestScore, score) }
    : { position, attempts: 1, lastScore: score, bestScore: score };
  const lines = [...results.results.filter((r) => r.position !== position), line].sort((a, b) => a.position - b.position);
  return {
    ...results,
    done: lines.length,
    weak: lines.filter((r) => r.lastScore < 100).map((r) => r.position),
    results: lines,
  };
}
