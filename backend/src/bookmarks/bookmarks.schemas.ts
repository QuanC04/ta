import { z } from 'zod';

export const idSchema = z.coerce.number().int().positive();

const timeSec = z.number().min(0).max(24 * 3600);
const note = z.string().trim().max(2000);

export const createBookmarkSchema = z.object({ timeSec, note: note.optional() });
export type CreateBookmark = z.infer<typeof createBookmarkSchema>;

export const updateBookmarkSchema = z
  .object({ timeSec, note })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field');
export type UpdateBookmark = z.infer<typeof updateBookmarkSchema>;
