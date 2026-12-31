import type { Card, CardFields, Rating, WordInfo } from "./api";

export const RATING_LABELS: Record<Rating, string> = {
  again: "Quên",
  hard: "Khó",
  good: "Được",
  easy: "Dễ",
};

export const RATING_ORDER: Rating[] = ["again", "hard", "good", "easy"];

/**
 * Next intervals of a card just answered "again" (it starts over as a new card).
 * Mirrors previewIntervals() in apps/server/src/modules/vocab/sm2.ts for repetitions = 0.
 */
export const RELEARN_PREVIEW: Record<Rating, number> = { again: 0, hard: 1, good: 1, easy: 4 };

/** 0 -> "hôm nay", 1 -> "1 ngày", 21 -> "3 tuần", 75 -> "2,5 tháng", 400 -> "1,1 năm". */
export function formatInterval(days: number): string {
  if (days <= 0) return "hôm nay";
  if (days < 14) return `${days} ngày`;
  if (days < 60) return `${Math.round(days / 7)} tuần`;
  const one = (n: number) => String(Number(n.toFixed(1))).replace(".", ",");
  if (days < 365) return `${one(days / 30)} tháng`;
  return `${one(days / 365)} năm`;
}

/** Where a card stands, for lists: "Mới", "Cần ôn", "Ôn lại sau 6 ngày". */
export function cardStatus(card: Pick<Card, "dueDay">, today: string): { label: string; due: boolean } {
  if (card.dueDay === null) return { label: "Mới", due: true };
  if (card.dueDay <= today) return { label: "Cần ôn", due: true };
  const days = Math.round((Date.parse(card.dueDay) - Date.parse(today)) / 86_400_000);
  return { label: `Ôn lại sau ${formatInterval(days)}`, due: false };
}

/** "3 cần ôn · 5 mới", leaving out the zero parts. */
export function waitingLabel(due: number, fresh: number): string {
  return [due > 0 && `${due} cần ôn`, fresh > 0 && `${fresh} mới`].filter(Boolean).join(" · ");
}

/** Biggest CSV the server accepts (about 1 MB of text); bigger files are refused before upload. */
export const MAX_CSV_BYTES = 1_000_000;

/** Pause after the last key press before a new word is looked up. */
export const WORD_LOOKUP_DELAY_MS = 700;
/**
 * Pause between cards when filling a whole deck, so the free Gemini quota (a few
 * requests a minute) is not used up and later cards still get a Vietnamese meaning.
 */
export const DECK_FILL_GAP_MS = 4_000;
/** Longer selections are sentences, not words: they are not looked up. */
const MAX_LOOKUP_LENGTH = 100;
const MAX_LOOKUP_WORDS = 6;

/** "  fix   up " -> "fix up". */
export const normalizeWord = (word: string) => word.trim().replace(/\s+/g, " ");

/** True for something worth looking up: a short English word or phrase. */
export function isLookupWord(word: string): boolean {
  const w = normalizeWord(word);
  return w.length > 0 && w.length <= MAX_LOOKUP_LENGTH && /[a-z]/i.test(w) && w.split(" ").length <= MAX_LOOKUP_WORDS;
}

/** The card fields a lookup can fill. */
export const LOOKUP_FIELDS = ["phonetic", "partOfSpeech", "meaning", "example", "synonyms"] as const;
export type LookupField = (typeof LOOKUP_FIELDS)[number];

/** "arrange,  sort out ," -> "arrange, sort out". */
export const joinSynonyms = (synonyms: readonly string[]) =>
  synonyms
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");

export const splitSynonyms = (synonyms: string) => synonyms.split(",").map((s) => s.trim()).filter(Boolean);

/** A lookup as card field values. */
export function infoToFields(info: WordInfo): Record<LookupField, string> {
  return {
    phonetic: info.phonetic,
    partOfSpeech: info.partOfSpeech,
    meaning: info.meaning,
    example: info.example,
    synonyms: joinSynonyms(info.synonyms),
  };
}

/**
 * Fills the fields still empty, or still holding what an earlier lookup put there (`auto`);
 * never what the user typed. Returns the new fields and what this lookup filled.
 */
export function fillFromLookup<T extends CardFields>(
  fields: T,
  info: WordInfo,
  auto: Partial<Record<LookupField, string>>,
): { fields: T; auto: Partial<Record<LookupField, string>> } {
  const found = infoToFields(info);
  const next = { ...fields };
  const filled: Partial<Record<LookupField, string>> = {};
  for (const key of LOOKUP_FIELDS) {
    const current = fields[key];
    if (current.trim() !== "" && current !== auto[key]) continue;
    next[key] = found[key];
    filled[key] = found[key];
  }
  return { fields: next, auto: filled };
}

/** What a lookup adds to a saved card: only its empty fields, only with something new. */
export function missingFromLookup(card: CardFields, info: WordInfo): Partial<Record<LookupField, string>> {
  const found = infoToFields(info);
  const changes: Partial<Record<LookupField, string>> = {};
  for (const key of LOOKUP_FIELDS) {
    if (card[key].trim() === "" && found[key] !== "") changes[key] = found[key];
  }
  return changes;
}

/** True when a lookup could still add something to the card. */
export const lacksLookupFields = (card: CardFields) => LOOKUP_FIELDS.some((key) => card[key].trim() === "");

/** A word as compared when typed by ear: any case, curly or straight apostrophes, no end punctuation. */
const comparable = (word: string) =>
  normalizeWord(word)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "");

/** Whether what was typed by ear is the card's word. */
export const sameWord = (typed: string, word: string) => comparable(typed) !== "" && comparable(typed) === comparable(word);

/** The example with the word blanked out ("I'd like a _____ ticket."), or null when it does not contain it. */
export function clozeOf(example: string, word: string): string | null {
  const escaped = normalizeWord(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped || !example.trim()) return null;
  const pattern = new RegExp(`(^|[^\\p{L}])${escaped}(?=$|[^\\p{L}])`, "giu");
  if (!pattern.test(example)) return null;
  return example.replace(pattern, (_, before: string) => `${before}_____`);
}
