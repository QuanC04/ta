import { z } from 'zod';

export const trackIdSchema = z.coerce.number().int().positive();

/** Multipart fields arrive as strings; an empty one means "not given". */
const optionalFormId = z.preprocess(
  (v) => (v === '' || v === undefined ? undefined : v),
  z.coerce.number().int().positive().optional(),
);

export const createTrackSchema = z.object({
  title: z.string().trim().max(255).optional(),
  folderId: optionalFormId,
});
export type CreateTrack = z.infer<typeof createTrackSchema>;

export const updateTrackSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    /** null takes the track out of its folder. */
    folderId: z.number().int().positive().nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field');
export type UpdateTrack = z.infer<typeof updateTrackSchema>;

export const updateProgressSchema = z
  .object({
    positionSec: z.number().min(0),
    playbackRate: z.number().min(0.25).max(4),
    durationSec: z.number().positive(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field');
export type UpdateProgress = z.infer<typeof updateProgressSchema>;
