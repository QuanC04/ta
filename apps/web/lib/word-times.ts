/** Lighting up the word being heard in a transcript line, from the backend's word times. */

import type { TranscriptLine, WordTimes } from "./api";

/** A word after the last one Whisper heard in a line is given this long, at most. */
export const UNHEARD_WORD_SEC = 0.3;

/** The words of a line as shown and as the backend times them: split at spaces, punctuation kept. */
export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/**
 * When each word of a line starts. A word Whisper did not hear (or only punctuation) gets a
 * time between its neighbours. null when the line is not synced, no word of it was heard, or
 * the times are for another version of its text.
 */
export function wordStarts(
  line: TranscriptLine,
  spans: readonly ([number, number] | null)[] | undefined,
): number[] | null {
  const count = splitWords(line.text).length;
  if (line.startSec === null || !spans || spans.length !== count || !spans.some(Boolean)) return null;
  const lineStart = line.startSec;
  const starts: number[] = [];
  let i = 0;
  while (i < count) {
    const span = spans[i];
    if (span) {
      starts.push(span[0]);
      i++;
      continue;
    }
    // A run of words without times, spread evenly between the words around it.
    let j = i;
    while (j < count && !spans[j]) j++;
    const runLength = j - i;
    const nextStart = j < count ? spans[j]![0] : null;
    // Never after the next word: starts must keep increasing for wordAt.
    const from = Math.min(i > 0 ? spans[i - 1]![1] : lineStart, nextStart ?? Infinity);
    const to = nextStart ?? Math.min(line.endSec ?? Infinity, from + runLength * UNHEARD_WORD_SEC);
    const step = Math.max(0, to - from) / runLength;
    for (let k = 0; k < runLength; k++) starts.push(from + k * step);
    i = j;
  }
  return starts;
}

/** Word starts for every line, or null for each line when the times do not fit the transcript. */
export function lineWordStarts(lines: readonly TranscriptLine[], times: WordTimes | null): (number[] | null)[] {
  const fits = times !== null && times.lines.length === lines.length;
  return lines.map((line, i) => (fits ? wordStarts(line, times.lines[i]) : null));
}

/** Index of the word being heard at `time` (the last one started), or -1 before the first. */
export function wordAt(starts: readonly number[], time: number): number {
  let index = -1;
  for (let i = 0; i < starts.length && starts[i] <= time; i++) index = i;
  return index;
}
