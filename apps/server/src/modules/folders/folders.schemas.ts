import { z } from 'zod';

export const folderIdSchema = z.coerce.number().int().positive();

const name = z.string().trim().min(1).max(100);
/** Free text such as "A2", "B1-B2", "IELTS 6.5"; empty clears it. */
const level = z
  .string()
  .trim()
  .max(20)
  .nullable()
  .transform((v) => (v ? v : null));

export const createFolderSchema = z.object({ name, level: level.optional() });
export type CreateFolder = z.infer<typeof createFolderSchema>;

export const updateFolderSchema = z
  .object({ name, level })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field');
export type UpdateFolder = z.infer<typeof updateFolderSchema>;
