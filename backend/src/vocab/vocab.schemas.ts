import { z } from 'zod';
import { FIELD_LIMITS } from './csv.js';
import { RATINGS } from './sm2.js';

export const idSchema = z.coerce.number().int().positive();
export const daySchema = z.iso.date();

const deckName = z.string().trim().min(1).max(100);
const trackId = z.number().int().positive().nullable();

export const createDeckSchema = z.object({ name: deckName, trackId: trackId.optional() });
export type CreateDeck = z.infer<typeof createDeckSchema>;

export const updateDeckSchema = z
  .object({ name: deckName, trackId })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field');
export type UpdateDeck = z.infer<typeof updateDeckSchema>;

const text = (max: number) => z.string().trim().max(max);
const clipSec = z.number().min(0).max(24 * 3600).nullable();

const cardFields = {
  word: text(FIELD_LIMITS.word).min(1),
  phonetic: text(FIELD_LIMITS.phonetic),
  meaning: text(FIELD_LIMITS.meaning),
  example: text(FIELD_LIMITS.example),
  note: text(FIELD_LIMITS.note),
  partOfSpeech: text(FIELD_LIMITS.partOfSpeech),
  synonyms: text(FIELD_LIMITS.synonyms),
  trackId,
  clipStartSec: clipSec,
  clipEndSec: clipSec,
};

export const createCardSchema = z
  .object({
    deckId: z.number().int().positive(),
    word: cardFields.word,
    phonetic: cardFields.phonetic.optional(),
    meaning: cardFields.meaning.optional(),
    example: cardFields.example.optional(),
    note: cardFields.note.optional(),
    partOfSpeech: cardFields.partOfSpeech.optional(),
    synonyms: cardFields.synonyms.optional(),
    trackId: cardFields.trackId.optional(),
    clipStartSec: cardFields.clipStartSec.optional(),
    clipEndSec: cardFields.clipEndSec.optional(),
  })
  .refine((c) => c.clipStartSec == null || c.clipEndSec == null || c.clipEndSec > c.clipStartSec, {
    message: 'clipEndSec must be after clipStartSec',
    path: ['clipEndSec'],
  });
export type CreateCard = z.infer<typeof createCardSchema>;

export const updateCardSchema = z
  .object({ deckId: z.number().int().positive(), ...cardFields })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field');
export type UpdateCard = z.infer<typeof updateCardSchema>;

export const listCardsQuerySchema = z.object({ trackId: idSchema });

export const reviewQuerySchema = z.object({ today: daySchema, deckId: idSchema.optional() });
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;

export const reviewCardSchema = z.object({ rating: z.enum(RATINGS), day: daySchema });
export type ReviewCard = z.infer<typeof reviewCardSchema>;

/** About 1 MB of text: thousands of cards, inside the 2 MB JSON body limit. */
export const importCsvSchema = z.object({ csv: z.string().min(1).max(1_000_000) });
export type ImportCsv = z.infer<typeof importCsvSchema>;
