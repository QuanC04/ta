/** What a lookup knows about a word's meaning: everything but the pronunciation. */
export interface WordSense {
  /** "noun", "phrasal verb"...; '' when unknown. */
  partOfSpeech: string;
  /** Short Vietnamese meaning from an AI provider. */
  meaning: string;
  example: string;
  /** At most `MAX_SYNONYMS`, without the word itself. */
  synonyms: string[];
}

/** Response of GET /dictionary. */
export interface WordInfo extends WordSense {
  word: string;
  /** IPA between slashes, always from the dictionary; '' when it has none. */
  phonetic: string;
  /** Where the sense (not the pronunciation) came from. */
  source: 'vilao' | 'gemini' | 'dictionary';
}

export const MAX_SYNONYMS = 5;

/** Card field limits (see vocab/csv.ts): longer values are cut so the card can be saved. */
const LIMITS = { partOfSpeech: 100, meaning: 1000, example: 2000, synonyms: 500 };

/** Trims, drops repeats and the word itself, and keeps what fits in a card. */
export function cleanSense(word: string, sense: WordSense): WordSense {
  const seen = new Set([word.trim().toLowerCase()]);
  const synonyms: string[] = [];
  let length = 0;
  for (const raw of sense.synonyms) {
    const synonym = raw.trim();
    const key = synonym.toLowerCase();
    if (!synonym || seen.has(key)) continue;
    // Joined with ", " in the card.
    if (length + synonym.length + (synonyms.length ? 2 : 0) > LIMITS.synonyms) break;
    seen.add(key);
    synonyms.push(synonym);
    length += synonym.length + (synonyms.length > 1 ? 2 : 0);
    if (synonyms.length === MAX_SYNONYMS) break;
  }
  return {
    partOfSpeech: sense.partOfSpeech.trim().slice(0, LIMITS.partOfSpeech),
    meaning: sense.meaning.trim().slice(0, LIMITS.meaning),
    example: sense.example.trim().slice(0, LIMITS.example),
    synonyms,
  };
}

/** True when the sense has nothing worth filling in. */
export function isEmptySense(sense: WordSense): boolean {
  return !sense.partOfSpeech && !sense.meaning && !sense.example && sense.synonyms.length === 0;
}
