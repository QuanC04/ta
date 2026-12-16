import {
  char,
  date,
  double,
  index,
  int,
  mediumtext,
  mysqlTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

/** A folder of tracks, e.g. "IELTS Cambridge 18" with level "B2". */
export const folders = mysqlTable('folders', {
  id: int().primaryKey().autoincrement(),
  name: varchar({ length: 100 }).notNull().unique(),
  level: varchar({ length: 20 }),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

/**
 * One uploaded listening track. The MP3 itself is on the audio disk (the R2 bucket, or
 * UPLOAD_DIR on this machine) under the key `fileName`.
 */
export const tracks = mysqlTable(
  'tracks',
  {
    id: int().primaryKey().autoincrement(),
    title: varchar({ length: 255 }).notNull(),
    originalName: varchar('original_name', { length: 255 }).notNull(),
    fileName: varchar('file_name', { length: 64 }).notNull().unique(),
    sizeBytes: int('size_bytes').notNull(),
    /** SHA-256 of the MP3 (hex), to spot the same file uploaded again. Null until first computed. */
    sha256: char({ length: 64 }),
    durationSec: double('duration_sec'),
    positionSec: double('position_sec').notNull().default(0),
    playbackRate: double('playback_rate').notNull().default(1),
    folderId: int('folder_id').references(() => folders.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    lastPlayedAt: timestamp('last_played_at', { mode: 'date' }),
  },
  (t) => [index('tracks_folder_id_idx').on(t.folderId)],
);

/** A marked moment in a track, with an optional note (a hard sentence, a new word...). */
export const bookmarks = mysqlTable(
  'bookmarks',
  {
    id: int().primaryKey().autoincrement(),
    trackId: int('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    timeSec: double('time_sec').notNull(),
    note: varchar({ length: 2000 }).notNull().default(''),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('bookmarks_track_time_idx').on(t.trackId, t.timeSec)],
);

/**
 * Peak levels of a track, computed once in the browser and stored here so the
 * waveform shows at once on the next visit. `peaks` is base64 of one byte (0-255) per point.
 */
export const waveforms = mysqlTable('waveforms', {
  trackId: int('track_id')
    .primaryKey()
    .references(() => tracks.id, { onDelete: 'cascade' }),
  pointsPerSec: smallint('points_per_sec').notNull(),
  peaks: mediumtext().notNull(),
});

/**
 * Words Whisper heard in a track, with their times: computed once (about a minute of CPU)
 * and reused every time the transcript is synced again. `words` is JSON: [[text, startMs, endMs], ...].
 */
export const trackWords = mysqlTable('track_words', {
  trackId: int('track_id')
    .primaryKey()
    .references(() => tracks.id, { onDelete: 'cascade' }),
  model: varchar({ length: 100 }).notNull(),
  words: mediumtext().notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

/** Per-track transcript header: where the text came from (e.g. "CD1 Track 3" in the book). */
export const transcripts = mysqlTable('transcripts', {
  trackId: int('track_id')
    .primaryKey()
    .references(() => tracks.id, { onDelete: 'cascade' }),
  label: varchar({ length: 100 }),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
});

/** One speaker turn (or sentence) of a transcript. Times stay null until the line is synced. */
export const transcriptLines = mysqlTable(
  'transcript_lines',
  {
    id: int().primaryKey().autoincrement(),
    trackId: int('track_id')
      .notNull()
      .references(() => transcripts.trackId, { onDelete: 'cascade' }),
    position: int().notNull(),
    speaker: varchar({ length: 50 }),
    text: text().notNull(),
    startSec: double('start_sec'),
    endSec: double('end_sec'),
  },
  (t) => [uniqueIndex('transcript_lines_track_position_idx').on(t.trackId, t.position)],
);

/**
 * Text read from a PDF (text layer or OCR) for a whole folder, plus how it was split
 * between the folder's tracks. `content` is JSON; the PDF itself is not kept.
 */
export const folderDocuments = mysqlTable(
  'folder_documents',
  {
    id: int().primaryKey().autoincrement(),
    folderId: int('folder_id')
      .notNull()
      .references(() => folders.id, { onDelete: 'cascade' }),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    content: mediumtext().notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('folder_documents_folder_id_idx').on(t.folderId)],
);

/**
 * Seconds of listening per local calendar day and track. The day comes from the browser,
 * so "today" is the learner's day, not the server's. Deleting a track keeps its time.
 */
export const listeningDays = mysqlTable(
  'listening_days',
  {
    id: int().primaryKey().autoincrement(),
    day: date({ mode: 'string' }).notNull(),
    trackId: int('track_id').references(() => tracks.id, { onDelete: 'set null' }),
    seconds: int().notNull().default(0),
  },
  (t) => [uniqueIndex('listening_days_day_track_idx').on(t.day, t.trackId)],
);

/**
 * One transcript line typed in dictation: `score` is the share of its words (0-100) typed right
 * without a hint or the answer. `lineText` is the line as it was then, so a line edited since
 * starts over. The day is the learner's local date, from the browser.
 */
export const dictationAttempts = mysqlTable(
  'dictation_attempts',
  {
    id: int().primaryKey().autoincrement(),
    trackId: int('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    position: int().notNull(),
    lineText: text('line_text').notNull(),
    score: smallint().notNull(),
    day: date({ mode: 'string' }).notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    index('dictation_attempts_track_position_idx').on(t.trackId, t.position),
    index('dictation_attempts_day_idx').on(t.day),
  ],
);

/** A set of flashcards: a topic ("Travel") or the new words of one track. */
export const decks = mysqlTable(
  'decks',
  {
    id: int().primaryKey().autoincrement(),
    name: varchar({ length: 100 }).notNull().unique(),
    trackId: int('track_id').references(() => tracks.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('decks_track_id_idx').on(t.trackId)],
);

/**
 * One flashcard with its spaced-repetition state (SM-2). `dueDay` is the learner's local day
 * the card is due again; null means a new card never reviewed. A card saved while listening
 * keeps its track and the moment of the sentence (clip) to hear the word in context.
 */
export const cards = mysqlTable(
  'cards',
  {
    id: int().primaryKey().autoincrement(),
    deckId: int('deck_id')
      .notNull()
      .references(() => decks.id, { onDelete: 'cascade' }),
    word: varchar({ length: 200 }).notNull(),
    phonetic: varchar({ length: 200 }).notNull().default(''),
    meaning: varchar({ length: 1000 }).notNull().default(''),
    example: varchar({ length: 2000 }).notNull().default(''),
    note: varchar({ length: 2000 }).notNull().default(''),
    /** "noun", "phrasal verb"... */
    partOfSpeech: varchar('part_of_speech', { length: 100 }).notNull().default(''),
    /** Comma separated: "arrange, sort out". */
    synonyms: varchar({ length: 500 }).notNull().default(''),
    trackId: int('track_id').references(() => tracks.id, { onDelete: 'set null' }),
    clipStartSec: double('clip_start_sec'),
    clipEndSec: double('clip_end_sec'),
    ease: double().notNull().default(2.5),
    intervalDays: int('interval_days').notNull().default(0),
    repetitions: int().notNull().default(0),
    lapses: int().notNull().default(0),
    dueDay: date('due_day', { mode: 'string' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    // The database collation ignores case, so "Apple" and "apple" count as the same word.
    uniqueIndex('cards_deck_word_idx').on(t.deckId, t.word),
    index('cards_due_day_idx').on(t.dueDay),
    index('cards_track_id_idx').on(t.trackId),
  ],
);

/** One answer while reviewing: 1 = again (forgot), 2 = hard, 3 = good, 4 = easy. */
export const reviews = mysqlTable(
  'reviews',
  {
    id: int().primaryKey().autoincrement(),
    cardId: int('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    day: date({ mode: 'string' }).notNull(),
    rating: smallint().notNull(),
    intervalDays: int('interval_days').notNull(),
    ease: double().notNull(),
    reviewedAt: timestamp('reviewed_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('reviews_card_id_idx').on(t.cardId), index('reviews_day_idx').on(t.day)],
);

export type Folder = typeof folders.$inferSelect;
export type Track = typeof tracks.$inferSelect;
export type NewTrack = typeof tracks.$inferInsert;
export type Bookmark = typeof bookmarks.$inferSelect;
export type Waveform = typeof waveforms.$inferSelect;
export type TrackWords = typeof trackWords.$inferSelect;
export type Transcript = typeof transcripts.$inferSelect;
export type TranscriptLine = typeof transcriptLines.$inferSelect;
export type FolderDocument = typeof folderDocuments.$inferSelect;
export type DictationAttempt = typeof dictationAttempts.$inferSelect;
export type Deck = typeof decks.$inferSelect;
export type Card = typeof cards.$inferSelect;
export type NewCard = typeof cards.$inferInsert;
