import { z } from 'zod';

export const idSchema = z.coerce.number().int().positive();
export const daySchema = z.iso.date();

export const recordAttemptSchema = z.object({
  /** The line's place in the transcript, from 0. */
  position: z.number().int().min(0),
  /** Share of the line's words typed right without a hint or the answer. */
  score: z.number().int().min(0).max(100),
  /** The learner's local date. */
  day: daySchema,
});
export type RecordAttempt = z.infer<typeof recordAttemptSchema>;

/** How one line of the current transcript went; lines never typed are left out. */
export interface LineResult {
  position: number;
  attempts: number;
  lastScore: number;
  bestScore: number;
}

export interface TrackDictation {
  trackId: number;
  /** Lines in the transcript now. */
  lines: number;
  /** Lines typed at least once. */
  done: number;
  /** Positions of the lines whose last try was not perfect, in transcript order. */
  weak: number[];
  results: LineResult[];
}

/** One row of the library: how far dictation got in a track. */
export interface DictationProgress {
  trackId: number;
  lines: number;
  done: number;
  weak: number;
}

export interface DictationStats {
  today: string;
  todayLines: number;
  /** Lines typed in the 7 days ending today. */
  weekLines: number;
  totalLines: number;
  /** Average score of every line typed; null before the first. */
  averageScore: number | null;
  /** The last 30 days ending today, oldest first, zero-filled. */
  days: { day: string; lines: number; averageScore: number | null }[];
  /** Tracks with the most lines to practise again, most first. */
  hardest: (DictationProgress & { title: string })[];
}
