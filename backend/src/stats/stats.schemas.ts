import { z } from 'zod';

const day = z.iso.date();

export const recordListeningSchema = z.object({
  trackId: z.number().int().positive(),
  day,
  // Sent every few seconds while playing; a cap stops one bad request from skewing the stats.
  seconds: z.number().int().min(1).max(3600),
});
export type RecordListening = z.infer<typeof recordListeningSchema>;

export const statsQuerySchema = day;

export interface StatsResponse {
  today: string;
  todaySec: number;
  totalSec: number;
  activeDays: number;
  currentStreak: number;
  bestStreak: number;
  /** The last 30 days ending today, oldest first, zero-filled. */
  days: { day: string; seconds: number }[];
  topTracks: { trackId: number; title: string; seconds: number }[];
}
