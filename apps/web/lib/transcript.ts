/** Turning raw text (subtitles, plain text, PDF / OCR lines) into transcript lines. */

import type { DocumentSegment, HeardWord, TranscriptLine, WordTimes } from "./api";

/** Speaking speed used to guess which MP3 a block of text belongs to. */
export const WORDS_PER_MINUTE = 150;

/** A short complete reply can stand alone. Timed speech takes priority over word count. */
export const DICTATION_MAX_WORDS = 20;
export const DICTATION_MIN_PART_WORDS = 4;
const TARGET_SEC = 4;
const PREFERRED_MAX_SEC = 5;
const MAX_EXERCISE_SEC = 7;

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
    .split(/(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|St)\.)(?<=[.!?]["”’)]?)\s+(?=["“'A-Z0-9])/)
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

type Wave = { peaks: Uint8Array; pointsPerSec: number };
type Span = [number, number] | null;
const CUT_SEARCH_SEC = 0.18;
const MIN_CLIP_SEC = 0.12;
const QUIET_RATIO = 0.2;
const PHRASE_PAUSE_SEC = 0.35;
const SPEECH_PADDING_SEC = 0.12;

const CLAUSE_START = /^(?:and|but|or|so|because|although|while|when|where|which|who|if|unless|until|before|after|since|then|that)$/i;
const PHRASE_START = /^(?:at|by|for|from|in|into|of|on|to|with|without|about|during|around|through|over)$/i;
const NEEDS_NEXT = /^(?:a|an|the|this|these|those|my|your|his|her|our|their|i|you|we|he|she|they|it|is|are|was|were|be|have|has|will|can|would|could|should|not|very)$/i;

/** Lower costs favour a pause or the start of a clause over breaking up a phrase. */
function breakCost(left: string, right: string): number {
  if (/[,;:–—]["”’)]?$/.test(left) || left === "-") return 0;
  if (NEEDS_NEXT.test(left) || CLAUSE_START.test(left) || PHRASE_START.test(left) || /^[-–—]$/.test(right)) return 48;
  if (CLAUSE_START.test(right)) return 4;
  if (PHRASE_START.test(right)) return 12;
  return 24;
}

/** Prefer 3–5 seconds without moving a natural break just to equalise two parts. */
function durationCost(seconds: number) {
  const distance = Math.abs(seconds - TARGET_SEC);
  const outside = Math.max(0, distance - (PREFERRED_MAX_SEC - TARGET_SEC));
  const overlong = Math.max(0, seconds - MAX_EXERCISE_SEC);
  return distance + 3 * outside ** 2 + 30 * overlong ** 2;
}

/** Choose breaks together so a good early pause does not leave a tiny fragment at the end. */
function cutLong(sentence: string, spans?: readonly Span[], wave: Wave | null = null): string[] {
  const words = wordsOf(sentence);
  const duration = (i: number, j: number) => {
    const start = spans?.[i];
    const end = spans?.[j - 1];
    return start && end && end[1] > start[0] ? end[1] - start[0] : null;
  };
  const seconds = duration(0, words.length);
  const fits = words.length <= DICTATION_MAX_WORDS && (seconds === null || seconds <= MAX_EXERCISE_SEC);
  if (fits && (seconds === null || seconds <= PREFERRED_MAX_SEC)) return [sentence];
  if (words.length < 2 * DICTATION_MIN_PART_WORDS) return [sentence];
  // For a sentence that already fits, only a real clause pause justifies a split.
  // A pause after a single introductory word must not force a cut somewhere else.
  const breaks = new Array<number>(words.length + 1).fill(Infinity);
  breaks[words.length] = 0;
  for (let i = DICTATION_MIN_PART_WORDS; i <= words.length - DICTATION_MIN_PART_WORDS; i++) {
    const phrase = breakCost(words[i - 1], words[i]);
    if (!spans) {
      breaks[i] = phrase;
      continue;
    }
    const left = spans[i - 1];
    const right = spans[i];
    if (!left || !right || left[1] > right[0] || left[0] >= right[0]) continue;
    const pause = right[0] - left[1] >= PHRASE_PAUSE_SEC || hasPause(wave, right[0] + WHISPER_LEAD_SEC);
    if (fits && (!pause || phrase > 4)) continue;
    breaks[i] = phrase + (pause ? 0 : 12);
  }
  const cost = new Array<number>(words.length + 1).fill(Infinity);
  const next: number[] = [];
  cost[words.length] = 0;
  for (let i = words.length - DICTATION_MIN_PART_WORDS; i >= 0; i--) {
    const limit = Math.min(i + DICTATION_MAX_WORDS, words.length);
    for (let j = i + DICTATION_MIN_PART_WORDS; j <= limit; j++) {
      if (i === 0 && j === words.length) continue;
      if (!Number.isFinite(breaks[j] + cost[j])) continue;
      const length = duration(i, j) ?? ((j - i) / WORDS_PER_MINUTE) * 60;
      const candidate = durationCost(length) + breaks[j] + cost[j];
      if (candidate < cost[i]) {
        cost[i] = candidate;
        next[i] = j;
      }
    }
  }
  if (!Number.isFinite(cost[0])) return [sentence];
  const parts: string[] = [];
  for (let i = 0; i < words.length; i = next[i]) parts.push(words.slice(i, next[i]).join(" "));
  return parts;
}

/** Keep sentence boundaries, including brief replies. */
export function splitForDictation(text: string, spans?: readonly Span[], wave: Wave | null = null): string[] {
  let offset = 0;
  return splitSentences(text).flatMap((sentence) => {
    const from = offset;
    offset += wordsOf(sentence).length;
    return cutLong(sentence, spans?.slice(from, offset), wave);
  });
}

/** A speaker change or a clear breath is stronger evidence than the text length. */
function joinsSpeech(text: string, next: string, speaker: string | null, duration: number, gap: number | null) {
  const count = wordsOf(text).length;
  const following = wordsOf(next).length;
  if (duration > MAX_EXERCISE_SEC || count + following > DICTATION_MAX_WORDS ||
      (gap !== null && gap >= PHRASE_PAUSE_SEC)) return false;
  const finished = SENTENCE_END.test(text.trimEnd());
  if (!finished) return true;
  return Boolean(speaker && count === 1 && /^(?:well|oh|hello|hi|um|uh)\.$/i.test(text.trim()));
}

/** Keep source positions for progress and scoring; never rewrite the saved transcript. */
export function dictationGroups(clips: TranscriptLine[], times: WordTimes | null, wave: Wave | null) {
  const groups: { first: number; last: number; clip: TranscriptLine }[] = [];
  clips.forEach((clip, i) => {
    const group = groups.at(-1);
    const prev = group?.clip;
    if (prev && prev.startSec !== null && prev.endSec === clip.startSec && clip.startSec !== null &&
        clip.endSec !== null && clip.endSec > clip.startSec && prev.speaker === clip.speaker) {
      const left = times?.lines[i - 1]?.at(-1);
      const right = times?.lines[i]?.[0];
      const gap = left && right ? right[0] - left[1] : null;
      if (joinsSpeech(prev.text, clip.text, clip.speaker, clip.endSec - prev.startSec, gap) &&
          !hasPause(wave, clip.startSec)) {
        group.last = i;
        group.clip = { ...prev, text: `${prev.text} ${clip.text}`, endSec: clip.endSec };
        return;
      }
    }
    groups.push({ first: i, last: i, clip });
  });
  return groups;
}

function hasPause(wave: Wave | null, time: number) {
  if (!wave) return false;
  const { peaks, pointsPerSec } = wave;
  const center = Math.round(time * pointsPerSec);
  const radius = Math.ceil(PHRASE_PAUSE_SEC * pointsPerSec);
  const local = peaks.subarray(Math.max(0, center - radius), center + radius);
  const threshold = Math.max(...local) * QUIET_RATIO;
  let run = 0;
  for (const peak of local) {
    run = peak <= threshold ? run + 1 : 0;
    if (run >= radius) return true;
  }
  return false;
}

/** Two adjacent quiet bins leave room on both sides for the player's pause latency. */
function quietCut(wave: Wave | null, target: number, low: number, high: number) {
  if (!wave) return target;
  const { peaks, pointsPerSec: rate } = wave;
  const first = Math.max(1, Math.ceil(Math.max(low, target - CUT_SEARCH_SEC) * rate));
  const last = Math.min(peaks.length - 1, Math.floor(Math.min(high, target + CUT_SEARCH_SEC) * rate));
  let loudest = 0;
  for (let i = first - 1; i <= last; i++) loudest = Math.max(loudest, peaks[i]);
  let best = target;
  let distance = Infinity;
  for (let i = first; i <= last; i++) {
    const delta = Math.abs(i / rate - target);
    if (Math.max(peaks[i - 1], peaks[i]) <= loudest * QUIET_RATIO && delta < distance) {
      best = i / rate;
      distance = delta;
    }
  }
  // Fast connected speech may have only one quiet bin between syllables.
  if (distance === Infinity && loudest > 0) {
    for (let i = first - 1; i <= last; i++) {
      const middle = (i + 0.5) / rate;
      const delta = Math.abs(middle - target);
      if (middle >= low && middle <= high && peaks[i] <= loudest * QUIET_RATIO && delta < distance) {
        best = middle;
        distance = delta;
      }
    }
  }
  return best;
}

/** Word highlighting leads speech. Undo that offset only for playback, between two known words. */
function speechCut(left: Span, right: Span, wave: Wave | null) {
  if (!left || !right || left[0] >= right[0] || left[1] > right[0]) return null;
  const low = left[0] + WHISPER_LEAD_SEC + Math.min(MIN_CLIP_SEC, (left[1] - left[0]) / 2);
  const high = right[0] + WHISPER_LEAD_SEC + Math.min(MIN_CLIP_SEC, (right[1] - right[0]) / 2);
  const target = Math.max(right[0], (left[1] + right[0]) / 2 + WHISPER_LEAD_SEC);
  return quietCut(wave, target, low, high);
}

/** Leave a little room for consonants on both sides of a measured pause. */
function speechBoundary(left: Span, right: Span, wave: Wave | null) {
  const cut = speechCut(left, right, wave);
  if (cut === null || !left || !right) return null;
  if (right[0] - left[1] < PHRASE_PAUSE_SEC) return { end: cut, start: cut };
  const end = left[1] + WHISPER_LEAD_SEC + SPEECH_PADDING_SEC;
  const start = right[0] + WHISPER_LEAD_SEC - SPEECH_PADDING_SEC;
  // A timing gap alone isn't enough to skip audible speech in the waveform.
  if (wave) {
    const { peaks, pointsPerSec: rate } = wave;
    const from = Math.floor(end * rate);
    const to = Math.ceil(start * rate);
    const margin = Math.ceil(PHRASE_PAUSE_SEC * rate);
    const loudest = Math.max(...peaks.subarray(Math.max(0, from - margin), from), ...peaks.subarray(to, to + margin));
    if (to > peaks.length || peaks.subarray(from, to).some((peak) => peak > loudest * QUIET_RATIO)) {
      return { end: cut, start: cut };
    }
  }
  return { end: roundSec(end), start: roundSec(start) };
}

/** Preserve explicit gaps and hand-adjusted timestamps. */
export function dictationLines(lines: TranscriptLine[], times: WordTimes | null, wave: Wave | null) {
  if (!times || times.lines.length !== lines.length) return lines;
  const result = lines.map((line) => ({ ...line }));
  for (let i = 1; i < result.length; i++) {
    const prev = result[i - 1];
    const next = result[i];
    const left = times.lines[i - 1];
    const right = times.lines[i];
    if (prev.startSec === null || next.endSec === null || next.startSec === null ||
        prev.endSec !== next.startSec || right[0]?.[0] !== next.startSec ||
        left.length !== wordsOf(prev.text).length || right.length !== wordsOf(next.text).length) continue;
    const boundary = speechBoundary(left.at(-1) ?? null, right[0], wave);
    if (!boundary || boundary.end <= prev.startSec + MIN_CLIP_SEC || boundary.start >= next.endSec - MIN_CLIP_SEC) continue;
    prev.endSec = boundary.end;
    next.startSec = boundary.start;
  }
  return result;
}

/** Keep the whole line if a proposed split lacks reliable word boundaries. */
export function timedDictationParts(line: TranscriptLine, spans: Span[] | undefined, wave: Wave | null): TranscriptLine[] {
  if (!spans || line.startSec === null || line.endSec === null || spans.length !== wordsOf(line.text).length) return [line];
  const parts = splitForDictation(line.text, spans, wave);
  if (parts.length < 2) return [line];
  const result: TranscriptLine[] = [];
  let startSec = line.startSec;
  let offset = 0;
  for (const text of parts) {
    offset += wordsOf(text).length;
    const boundary = offset === spans.length
      ? { end: line.endSec, start: line.endSec }
      : speechBoundary(spans[offset - 1], spans[offset], wave);
    if (!boundary || boundary.end <= startSec + MIN_CLIP_SEC || boundary.start > line.endSec) return [line];
    result.push({ ...line, text, startSec, endSec: boundary.end });
    startSec = boundary.start;
  }
  return result;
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
    const spans: Span[] = block.map((word) => [word.startSec, word.endSec]);
    return splitForDictation(block.map((w) => w.text).join(" "), spans).map((text) => {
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
