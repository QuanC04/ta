import { z } from 'zod';

export const idSchema = z.coerce.number().int().positive();

/** One PDF page: lines read from its text layer ("text") or by OCR ("ocr"). */
const pageSchema = z.object({
  page: z.number().int().min(1),
  source: z.enum(['text', 'ocr']),
  lines: z.array(z.string().max(5000)).max(3000),
});

/**
 * A run of lines that starts at line `start` (counted over all pages) and ends where
 * the next segment starts. It goes to `trackId`, or nowhere when `skip` (answer keys...).
 */
const segmentSchema = z.object({
  start: z.number().int().min(0),
  trackId: z.number().int().positive().nullable(),
  skip: z.boolean(),
  label: z.string().trim().max(100).nullable(),
});

export const documentContentSchema = z.object({
  pages: z.array(pageSchema).min(1).max(500),
  segments: z.array(segmentSchema).max(500).default([]),
});
export type DocumentContent = z.infer<typeof documentContentSchema>;

export const createDocumentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  content: documentContentSchema,
});
export type CreateDocument = z.infer<typeof createDocumentSchema>;

export const updateDocumentSchema = z.object({ content: documentContentSchema });
export type UpdateDocument = z.infer<typeof updateDocumentSchema>;

export interface DocumentSummary {
  id: number;
  folderId: number;
  fileName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentResponse extends DocumentSummary {
  content: DocumentContent;
}
