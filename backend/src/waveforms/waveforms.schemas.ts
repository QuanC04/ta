import { z } from 'zod';

export const trackIdSchema = z.coerce.number().int().positive();

/** One byte per point, base64: 2 hours at 20 points/s is ~192 KB of text. */
export const saveWaveformSchema = z.object({
  pointsPerSec: z.number().int().min(1).max(100),
  peaks: z
    .string()
    .min(4)
    .max(1_000_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'peaks must be base64'),
});
export type SaveWaveform = z.infer<typeof saveWaveformSchema>;

export interface WaveformResponse {
  pointsPerSec: number;
  peaks: string;
}
