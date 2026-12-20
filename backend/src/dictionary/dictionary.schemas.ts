import { z } from 'zod';

export const lookupQuerySchema = z.object({
  /** An English word or phrase: "enquire", "fix up". */
  word: z.string().trim().min(1).max(100).regex(/[a-z]/i, 'Send an English word or phrase'),
  /** The sentence the word came from, to pick the meaning used there. */
  context: z.string().trim().max(500).default(''),
});
export type LookupQuery = z.infer<typeof lookupQuerySchema>;

export const translateSchema = z.object({ text: z.string().trim().min(1).max(5000) });
export type TranslateInput = z.infer<typeof translateSchema>;
