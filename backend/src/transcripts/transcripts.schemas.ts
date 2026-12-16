import { z } from 'zod';

export const idSchema = z.coerce.number().int().positive();

/** Words to find in every transcript: at least 2 characters, so a search is never "everything". */
export const searchQuerySchema = z.string().trim().min(2).max(100);

/** Most lines one search answers with. */
export const SEARCH_LIMIT = 50;

/** A transcript line that contains the words searched for, with its track. */
export interface TranscriptMatch {
  trackId: number;
  title: string;
  position: number;
  speaker: string | null;
  text: string;
  /** null until the line is synced: the result then opens the track at its start. */
  startSec: number | null;
}

const seconds = z.number().min(0).max(24 * 3600).nullable();

export const transcriptLineSchema = z.object({
  speaker: z.string().trim().max(50).nullable().default(null),
  text: z.string().trim().min(1).max(5000),
  startSec: seconds.default(null),
  endSec: seconds.default(null),
});

/** The whole transcript is saved at once: lines are short and edited together. */
export const saveTranscriptSchema = z.object({
  label: z.string().trim().max(100).nullable().default(null),
  lines: z.array(transcriptLineSchema).max(3000),
});
export type SaveTranscript = z.infer<typeof saveTranscriptSchema>;
export type TranscriptLineInput = z.infer<typeof transcriptLineSchema>;

export interface TranscriptLineResponse {
  position: number;
  speaker: string | null;
  text: string;
  startSec: number | null;
  endSec: number | null;
}

export interface TranscriptResponse {
  trackId: number;
  label: string | null;
  updatedAt: string;
  lines: TranscriptLineResponse[];
}

/** For the library: which tracks have a transcript and how much of it is synced. */
export interface TranscriptSummary {
  trackId: number;
  label: string | null;
  lineCount: number;
  syncedCount: number;
}
