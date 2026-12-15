/** A word Whisper heard, with its times in seconds. */
export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

/** Where one transcript line starts, from the words Whisper heard. */
export interface LineTiming {
  startSec: number | null;
  /** Only for the last line: where the speech ends. The others end where the next line starts. */
  endSec: number | null;
  /** Share of the line's words that Whisper heard the same (0-1). */
  confidence: number;
}

/**
 * Start a line this much before its first word: Whisper's word times (DTW) are a little late.
 * Measured on a real track against speech onsets in the waveform: median error 0.06 s with 0.2 s.
 */
export const ALIGN_LEAD_SEC = 0.2;
/** Let the last line run this long after its last word. */
export const ALIGN_TAIL_SEC = 0.3;
/** Larger alignments would use too much memory (one byte per cell). */
export const MAX_ALIGN_CELLS = 50_000_000;

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];

/**
 * Words as compared: lowercase letters, digits and apostrophes, so "S-A-N-J-A-Y" -> s a n j a y,
 * "Don’t" -> don't. Numbers up to 20 become words, as Whisper may write either.
 */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) && Number(w) < NUMBER_WORDS.length ? NUMBER_WORDS[Number(w)] : w));
}

/** 2 for the same word, 1 for the same first four letters (plural, tense...), else -1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 2;
  if (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4)) return 1;
  return -1;
}

const GAP = -1;
const DIAGONAL = 0;
const SKIP_SCRIPT = 1; // a transcript word Whisper did not hear
const SKIP_HEARD = 2; // a heard word that is not in the transcript

/**
 * Lines up the transcript words with the heard words (Needleman–Wunsch, in order).
 * Heard words before the first and after the last transcript word cost nothing (an announced
 * track number, music...). Returns, for each transcript word, the index of its heard word or -1.
 */
export function alignSequences(script: readonly string[], heard: readonly string[]): number[] {
  const n = script.length;
  const m = heard.length;
  const pairs: number[] = Array.from({ length: n }, () => -1);
  if (n === 0 || m === 0) return pairs;
  if ((n + 1) * (m + 1) > MAX_ALIGN_CELLS) {
    throw new RangeError(`Too many words to align (${n} x ${m})`);
  }
  const width = m + 1;
  const moves = new Uint8Array((n + 1) * width);
  let prev = new Float64Array(width); // row 0: skipping heard words at the start is free
  let cur = new Float64Array(width);
  moves.fill(SKIP_HEARD, 1, width);
  for (let i = 1; i <= n; i++) {
    cur[0] = i * GAP;
    moves[i * width] = SKIP_SCRIPT;
    for (let j = 1; j <= m; j++) {
      const diagonal = prev[j - 1] + similarity(script[i - 1], heard[j - 1]);
      const up = prev[j] + GAP;
      const left = cur[j - 1] + GAP;
      let best = diagonal;
      let move = DIAGONAL;
      if (up > best) {
        best = up;
        move = SKIP_SCRIPT;
      }
      if (left > best) {
        best = left;
        move = SKIP_HEARD;
      }
      cur[j] = best;
      moves[i * width + j] = move;
    }
    [prev, cur] = [cur, prev];
  }
  // Skipping heard words at the end is free too: start from the best cell of the last row.
  let j = 0;
  for (let k = 1; k <= m; k++) if (prev[k] > prev[j]) j = k;
  let i = n;
  while (i > 0 && j > 0) {
    const move = moves[i * width + j];
    if (move === DIAGONAL) {
      pairs[i - 1] = j - 1;
      i--;
      j--;
    } else if (move === SKIP_SCRIPT) {
      i--;
    } else {
      j--;
    }
  }
  return pairs;
}

const round = (sec: number) => Math.round(sec * 100) / 100;

/** The heard words as compared, each with the times of the word Whisper wrote. */
function normalizeHeard(words: readonly TimedWord[]): { word: string; start: number; end: number }[] {
  const heard: { word: string; start: number; end: number }[] = [];
  for (const w of words) for (const word of normalizeWords(w.text)) heard.push({ word, start: w.start, end: w.end });
  return heard;
}

/** Start time (and confidence) of each transcript line, from the words Whisper heard. */
export function alignLines(lines: readonly string[], words: readonly TimedWord[]): LineTiming[] {
  const script: { word: string; line: number }[] = [];
  lines.forEach((text, line) => normalizeWords(text).forEach((word) => script.push({ word, line })));
  const heard = normalizeHeard(words);

  const pairs = alignSequences(
    script.map((s) => s.word),
    heard.map((h) => h.word),
  );

  const timings: LineTiming[] = lines.map(() => ({ startSec: null, endSec: null, confidence: 0 }));
  const counts = lines.map(() => ({ total: 0, same: 0, first: -1, last: -1 }));
  script.forEach(({ word, line }, k) => {
    const c = counts[line];
    c.total++;
    const h = pairs[k];
    if (h < 0) return;
    if (similarity(word, heard[h].word) > 0) c.same++;
    if (c.first < 0) c.first = h;
    c.last = h;
  });

  let previousStart = -Infinity;
  counts.forEach((c, line) => {
    if (c.total === 0) return;
    timings[line].confidence = round(c.same / c.total);
    if (c.first < 0) return;
    const start = round(Math.max(0, heard[c.first].start - ALIGN_LEAD_SEC));
    // Starts must increase: a line heard before the previous one was matched wrongly.
    if (start <= previousStart) return;
    timings[line].startSec = start;
    previousStart = start;
  });

  const lastLine = lines.length - 1;
  const last = counts[lastLine];
  const lastStart = timings[lastLine]?.startSec ?? null;
  if (last && last.last >= 0 && lastStart !== null) {
    const end = round(heard[last.last].end + ALIGN_TAIL_SEC);
    if (end > lastStart) timings[lastLine].endSec = end;
  }
  return timings;
}

/** When one word of a transcript line is said, in seconds. */
export interface WordTiming {
  start: number;
  end: number;
}

/** The words of a line as the page shows them: split at spaces, punctuation kept ("Clive."). */
export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/**
 * When each word of each line is said, from the words Whisper heard: one entry per word of
 * splitWords(line), null where Whisper heard nothing in its place. Times start ALIGN_LEAD_SEC
 * early, like the lines, so the first word of a line lights up when the line does.
 */
export function alignWords(lines: readonly string[], words: readonly TimedWord[]): (WordTiming | null)[][] {
  const script: { word: string; line: number; index: number }[] = [];
  const timings = lines.map((text, line) => {
    const tokens = splitWords(text);
    tokens.forEach((token, index) => normalizeWords(token).forEach((word) => script.push({ word, line, index })));
    return tokens.map((): WordTiming | null => null);
  });
  const heard = normalizeHeard(words);

  const pairs = alignSequences(
    script.map((s) => s.word),
    heard.map((h) => h.word),
  );

  // "S-A-N-J-A-Y," is several compared words: it runs from the first to the last of them.
  script.forEach(({ line, index }, k) => {
    const h = pairs[k];
    if (h < 0) return;
    const start = round(Math.max(0, heard[h].start - ALIGN_LEAD_SEC));
    const end = round(Math.max(start, heard[h].end - ALIGN_LEAD_SEC));
    const known = timings[line][index];
    timings[line][index] = known ? { start: known.start, end: Math.max(known.end, end) } : { start, end };
  });

  // Starts must not go back: a word heard before the one ahead of it was matched wrongly.
  let previousStart = -Infinity;
  for (const line of timings) {
    line.forEach((timing, index) => {
      if (!timing) return;
      if (timing.start < previousStart) line[index] = null;
      else previousStart = timing.start;
    });
  }
  return timings;
}
