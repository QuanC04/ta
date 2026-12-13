/** Turning raw text (subtitles, plain text, PDF / OCR lines) into transcript lines. */

import type { DocumentSegment, HeardWord, TranscriptLine } from "./api";

/** Speaking speed used to guess which MP3 a block of text belongs to. */
export const WORDS_PER_MINUTE = 150;

/**
 * Dictation lines are short enough to type after one hearing (like dailydictation.com):
 * shorter pieces are joined to the next one, longer sentences are cut at a comma.
 */
export const DICTATION_MIN_WORDS = 3;
export const DICTATION_MAX_WORDS = 20;
/** A long sentence is only cut where both parts keep at least this many words. */
export const DICTATION_MIN_PART_WORDS = 5;

const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})`;
const CUE_TIME = new RegExp(`^\\s*${TIME}\\s*-->\\s*${TIME}`);

function toSeconds(h: string | undefined, m: string, s: string, ms: string): number {
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;
}

/** Splits "Name: text" or a WebVTT voice tag "<v Name>text". */
function speakerOf(text: string): { speaker: string | null; text: string } {
  const voice = text.match(/^<v(?:\.[^\s>]*)?\s+([^>]+)>(.*)$/);
  if (voice) return { speaker: voice[1].trim(), text: voice[2].replace(/<\/v>/g, "").trim() };
  const named = text.match(/^([A-Z][A-Za-z'.-]{0,30}):\s+(.+)$/);
  if (named) return { speaker: named[1], text: named[2] };
  return { speaker: null, text };
}

/** Reads .srt or .vtt: one transcript line per cue, with its start and end. */
export function parseSubtitles(source: string): TranscriptLine[] {
  const lines: TranscriptLine[] = [];
  for (const block of source.replace(/\r/g, "").split(/\n{2,}/)) {
    const rows = block.split("\n");
    const timeRow = rows.findIndex((r) => CUE_TIME.test(r));
    if (timeRow < 0) continue; // header, NOTE or STYLE block
    const m = rows[timeRow].match(CUE_TIME)!;
    const raw = rows
      .slice(timeRow + 1)
      .join(" ")
      .replace(/<(?!v[\s.])[^>]+>/g, "") // drop styling tags but keep voice tags
      .trim();
    if (!raw) continue;
    lines.push({
      ...speakerOf(raw),
      startSec: toSeconds(m[1], m[2], m[3], m[4]),
      endSec: toSeconds(m[5], m[6], m[7], m[8]),
    });
  }
  return lines;
}

export function isSubtitleFile(name: string): boolean {
  return /\.(srt|vtt)$/i.test(name);
}

// --- Headings (where one track's script starts) -----------------------------------------

const HEADING =
  /^\s*((?:CD\s*\d+\s*[-–.]?\s*)?(?:Track|Audio|Recording|Listening|Script|Audioscript|Conversation|Part|Section)\s*\d+(?:[.:]\d+)?)\s*$/i;

/** "CD1 Track 3" for a heading line, null for any other line. */
export function headingOf(line: string): string | null {
  const m = line.match(HEADING);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
}

/**
 * One segment per heading. Text before the first heading (answer keys, instructions)
 * becomes a segment that is skipped by default.
 */
export function autoSegments(lines: readonly string[]): DocumentSegment[] {
  const segments: DocumentSegment[] = [];
  lines.forEach((line, i) => {
    const label = headingOf(line);
    if (label) segments.push({ start: i, trackId: null, skip: false, label });
  });
  if (segments.length === 0 || segments[0].start > 0) {
    segments.unshift({ start: 0, trackId: null, skip: segments.length > 0, label: null });
  }
  return segments;
}

/** The lines of segment `index`: from its start to the next segment's start. */
export function segmentLines(lines: readonly string[], segments: readonly DocumentSegment[], index: number): string[] {
  const end = index + 1 < segments.length ? segments[index + 1].start : lines.length;
  return lines.slice(segments[index].start, end);
}

// --- Speaker turns ---------------------------------------------------------------

/** Words that often start a line but are never speaker labels. */
const NOT_SPEAKERS = new Set(
  (
    "I OK Ok Yes No Well So But And Or The Oh Right Fine Great Sure Good Really Mm Hmm Um Er Hi Hello " +
    "Wow Ah We You He She It They That This There What How Where When Why Who Do Does Did Is Are Was " +
    "Can Could Would Will Let Thanks Thank Please Now Then Just Actually Yeah Okay Not My Our Your Any " +
    "All In On At For To Of With From If As An"
  ).split(" "),
);

const LEAD = /^([A-Z][A-Za-z'-]{0,19})(:?)\s+(\S.*)$/;

/**
 * Finds the speaker labels of a dialogue:
 * - any word followed by a colon ("D: OK");
 * - a name opening a line ("Amanda Dubai Palm...") when it opens two or more lines, or
 *   when its initial is used as a label too (books write "Amanda" once, then "A");
 * - single capitals ("A", "L") that are initials of those names, or that open three or
 *   more lines when no names are known.
 */
export function detectSpeakers(lines: readonly string[]): Set<string> {
  const colonWords = new Set<string>();
  const names = new Map<string, number>();
  const initials = new Map<string, number>();
  for (const line of lines) {
    const m = line.trim().match(LEAD);
    if (!m || NOT_SPEAKERS.has(m[1])) continue;
    const [, word, colon] = m;
    if (colon) colonWords.add(word);
    const counts = word.length === 1 ? initials : names;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const speakers = new Set(colonWords);
  for (const [name, count] of names) {
    if (count >= 2 || (initials.get(name[0]) ?? 0) >= 2) speakers.add(name);
  }
  const nameInitials = new Set([...speakers].filter((s) => s.length > 1).map((s) => s[0]));
  for (const [letter, count] of initials) {
    if (nameInitials.has(letter) || (speakers.size === 0 && count >= 3)) speakers.add(letter);
  }
  return speakers;
}

/** Replaces an initial ("A") by the only name that starts with it ("Amanda"). */
function fullName(speaker: string, speakers: Set<string>): string {
  if (speaker.length !== 1) return speaker;
  const names = [...speakers].filter((s) => s.length > 1 && s[0] === speaker);
  return names.length === 1 ? names[0] : speaker;
}

/** Splits text after . ! ? when the next sentence starts with a capital or a quote. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=["“'A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Plain lines → transcript lines. A dialogue gives one line per speaker turn, with the
 * lines that were wrapped by the page joined back; a monologue gives one line per sentence.
 * Heading lines ("CD1 Track 3") are dropped.
 */
export function linesToTranscript(raw: readonly string[]): TranscriptLine[] {
  const lines = raw.map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l && !headingOf(l));
  const speakers = detectSpeakers(lines);
  const blank = { startSec: null, endSec: null };

  if (speakers.size === 0) {
    return splitForDictation(lines.join(" ")).map((text) => ({ speaker: null, text, ...blank }));
  }

  const turns: TranscriptLine[] = [];
  for (const line of lines) {
    const m = line.match(LEAD);
    if (m && speakers.has(m[1])) {
      turns.push({ speaker: fullName(m[1], speakers), text: m[3].trim(), ...blank });
    } else if (turns.length > 0) {
      turns[turns.length - 1].text += ` ${line}`;
    } else {
      turns.push({ speaker: null, text: line, ...blank });
    }
  }
  // One line per dictation-sized piece; every piece keeps its speaker.
  return turns.flatMap((turn) => splitForDictation(turn.text).map((text) => ({ ...turn, text })));
}

// --- Dictation-sized lines -------------------------------------------------------

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

/** Cuts a sentence that is too long after the , ; : or dash nearest its middle, again and again. */
function cutLong(sentence: string): string[] {
  const words = wordsOf(sentence);
  if (words.length <= DICTATION_MAX_WORDS) return [sentence];
  let best = -1;
  // Cut after words[k]: both parts must keep DICTATION_MIN_PART_WORDS words.
  for (let k = DICTATION_MIN_PART_WORDS - 1; k < words.length - DICTATION_MIN_PART_WORDS; k++) {
    const pause = /[,;:\u2014\u2013]$/.test(words[k]) || /^[-\u2014\u2013]$/.test(words[k]);
    if (pause && (best < 0 || Math.abs(k + 1 - words.length / 2) < Math.abs(best + 1 - words.length / 2))) best = k;
  }
  if (best < 0) return [sentence];
  return [...cutLong(words.slice(0, best + 1).join(" ")), ...cutLong(words.slice(best + 1).join(" "))];
}

/**
 * Text → pieces for dictation: one sentence each, long sentences cut at a comma, and very
 * short ones ("Yes." "Oh, right.") joined to the next piece (or the previous, at the end).
 */
export function splitForDictation(text: string): string[] {
  const pieces = splitSentences(text).flatMap(cutLong);
  const joined: string[] = [];
  let carry = "";
  for (const piece of pieces) {
    const withCarry = carry ? `${carry} ${piece}` : piece;
    if (wordsOf(piece).length < DICTATION_MIN_WORDS) {
      carry = withCarry;
      continue;
    }
    joined.push(withCarry);
    carry = "";
  }
  if (carry) {
    if (joined.length > 0) joined[joined.length - 1] += ` ${carry}`;
    else joined.push(carry);
  }
  return joined;
}

/** Splits one transcript line for dictation; only the first piece keeps the line's start. */
export function splitLineForDictation(line: TranscriptLine): TranscriptLine[] {
  const parts = splitForDictation(line.text);
  if (parts.length < 2) return [line];
  return parts.map((text, k) => ({ speaker: line.speaker, text, startSec: k === 0 ? line.startSec : null, endSec: null }));
}

// --- Lines from the words Whisper heard -------------------------------------------

/** Silence after a sentence end that starts a new block: short pieces are never joined across it. */
export const SENTENCE_PAUSE_SEC = 0.8;
/** A line starts this long before its first word, as when Whisper syncs a transcript (backend ALIGN_LEAD_SEC). */
export const WHISPER_LEAD_SEC = 0.2;
/** A spoken intro ("Track 11. Unit 2. Listening.") is a block of sentences this short at most. */
const INTRO_MAX_WORDS = 4;

const SENTENCE_END = /[.?!]["”')]?$/;
/** A spoken announcement, numbers said as words included: "Unit one track four". */
const SPOKEN_HEADING =
  /^(?:cd|unit|track|audio|recording|listening|part|section|exercise)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i;
const roundSec = (sec: number) => Math.round(sec * 100) / 100;

/** "Track 11" when a block is only a spoken heading ("Track 11. Unit 2. Listening."), else null. */
function introLabel(block: readonly HeardWord[]): string | null {
  const sentences = splitSentences(block.map((w) => w.text).join(" "));
  if (sentences.length === 0 || sentences.some((s) => wordsOf(s).length > INTRO_MAX_WORDS)) return null;
  const first = sentences[0].replace(/[.?!]+$/, "");
  return headingOf(first) ?? (SPOKEN_HEADING.test(first) ? first : null);
}

/**
 * Whisper's words → dictation-sized lines (same rules as a pasted text), each starting at its
 * first word. A pause after a sentence end separates blocks, and a spoken intro block such as
 * "Track 11. Unit 2." is dropped: its heading comes back as `label`. No speakers: Whisper
 * does not tell voices apart.
 */
export function wordsToTranscript(words: readonly HeardWord[]): { lines: TranscriptLine[]; label: string | null } {
  // One entry per word as splitForDictation counts them (a word never holds a space, but be safe).
  const flat = words.flatMap((w) => wordsOf(w.text).map((text) => ({ ...w, text })));
  const blocks: HeardWord[][] = [];
  flat.forEach((w, i) => {
    const prev = flat[i - 1];
    if (!prev || (SENTENCE_END.test(prev.text) && w.startSec - prev.endSec >= SENTENCE_PAUSE_SEC)) blocks.push([]);
    blocks[blocks.length - 1].push(w);
  });

  const label = blocks.length > 1 ? introLabel(blocks[0]) : null;
  if (label) blocks.shift();

  const lines = blocks.flatMap((block) => {
    let next = 0;
    return splitForDictation(block.map((w) => w.text).join(" ")).map((text) => {
      const first = block[Math.min(next, block.length - 1)];
      next += wordsOf(text).length;
      return { speaker: null, text, startSec: roundSec(Math.max(0, first.startSec - WHISPER_LEAD_SEC)), endSec: null };
    });
  });
  return { lines, label };
}

export function wordCount(lines: readonly string[]): number {
  return lines.join(" ").split(/\s+/).filter(Boolean).length;
}

/** Expected length of a block of text read aloud, in seconds. */
export function estimatedSeconds(lines: readonly string[]): number {
  return (wordCount(lines) / WORDS_PER_MINUTE) * 60;
}

/** How far a track's duration is from the expected one: 0 is a perfect fit. */
export function lengthMismatch(lines: readonly string[], durationSec: number | null): number {
  if (!durationSec) return Infinity;
  return Math.abs(estimatedSeconds(lines) - durationSec) / durationSec;
}

/** Seconds played when previewing a track to see which script it matches. */
export const PREVIEW_SEC = 10;

/**
 * Fills in line ends before saving: a line ends where the next timed line starts (or at
 * the end of the track), unless it already ends earlier (a pause, from subtitles).
 */
export function withLineEnds(lines: readonly TranscriptLine[], durationSec: number | null): TranscriptLine[] {
  return lines.map((line, i) => {
    if (line.startSec === null) return { ...line, endSec: null };
    const next = lines.slice(i + 1).find((l) => l.startSec !== null)?.startSec ?? durationSec ?? null;
    const limit = next !== null && next > line.startSec ? next : null;
    const end = line.endSec !== null && line.endSec > line.startSec ? line.endSec : null;
    return { ...line, endSec: end !== null && limit !== null ? Math.min(end, limit) : (end ?? limit) };
  });
}

/** Index of the line playing at `time`, or -1. Lines must have their ends filled in. */
export function lineAt(lines: readonly TranscriptLine[], time: number): number {
  return lines.findIndex((l) => l.startSec !== null && l.endSec !== null && time >= l.startSec && time < l.endSec);
}
