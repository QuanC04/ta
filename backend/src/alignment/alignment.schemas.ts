import { z } from 'zod';
import type { LineTiming } from './align.js';

export const trackIdSchema = z.coerce.number().int().positive();

/** The transcript as it is on screen (saved or not): one text per line, speakers left out. */
export const alignSchema = z.object({
  // A blank line (being edited) gets no time.
  lines: z.array(z.string().trim().max(5000)).min(1).max(3000),
  /** Let Whisper hear the track again instead of reusing the stored words. */
  force: z.boolean().default(false),
});
export type AlignRequest = z.infer<typeof alignSchema>;

export interface AlignResponse {
  /** One per requested line, in the same order. */
  lines: LineTiming[];
  model: string;
  /** How many words Whisper heard in the track. */
  heardWords: number;
  /** 0 when the stored words were reused. */
  elapsedSec: number;
  cached: boolean;
}

/** Whisper's words for a track, to build a transcript from (POST /tracks/:id/transcribe). */
export const transcribeSchema = z.object({
  /** Let Whisper hear the track again instead of reusing the stored words. */
  force: z.boolean().default(false),
});
export type TranscribeRequest = z.infer<typeof transcribeSchema>;

/** A word as Whisper wrote it (with its punctuation and capitals), in seconds from the start. */
export interface HeardWord {
  text: string;
  startSec: number;
  endSec: number;
}

export interface TranscribeResponse {
  words: HeardWord[];
  model: string;
  /** 0 when the stored words were reused. */
  elapsedSec: number;
  cached: boolean;
}

export interface AlignmentStatus {
  /** whisper-cli and the model are where WHISPER_CLI / WHISPER_MODEL say. */
  installed: boolean;
  model: string;
  /** Usual seconds of work per second of audio for this recognizer (whisper.cpp or Workers AI). */
  secondsPerAudioSecond: number;
}

/** When each word of the saved transcript is said (GET /tracks/:trackId/word-times). */
export interface WordTimesResponse {
  /** What heard the track, or null when nothing has yet (no word times then). */
  model: string | null;
  /**
   * One per saved line (none when model is null); in each, one per word of its text split at
   * spaces: [startSec, endSec], or null where Whisper heard nothing in its place.
   */
  lines: ([number, number] | null)[][];
}
