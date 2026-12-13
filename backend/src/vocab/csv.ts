/**
 * CSV for flashcards. Reads comma, semicolon or tab separated files (Excel, Google Sheets,
 * Anki "notes in plain text") with RFC 4180 quoting; writes comma separated UTF-8 with a BOM
 * so Excel shows Vietnamese correctly.
 */

export interface CardFields {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  note: string;
  partOfSpeech: string;
  synonyms: string;
}

/** New fields go last, so files written before them still read by position. */
export const CARD_FIELDS = ['word', 'meaning', 'phonetic', 'example', 'note', 'partOfSpeech', 'synonyms'] as const;

/** Column order without a header row. Two columns ("apple,quả táo") read as word + meaning. */
const POSITIONAL: readonly (keyof CardFields)[] = CARD_FIELDS;

export const FIELD_LIMITS: Record<keyof CardFields, number> = {
  word: 200,
  phonetic: 200,
  meaning: 1000,
  example: 2000,
  note: 2000,
  partOfSpeech: 100,
  synonyms: 500,
};

/** Header names (lowercase, without accents) for each field. */
const HEADER_NAMES: Record<keyof CardFields, string[]> = {
  word: ['word', 'tu', 'tu vung', 'term', 'front'],
  meaning: ['meaning', 'nghia', 'definition', 'translation', 'back'],
  phonetic: ['phonetic', 'phien am', 'ipa', 'pronunciation'],
  example: ['example', 'vi du', 'cau vi du', 'sentence'],
  note: ['note', 'notes', 'ghi chu'],
  partOfSpeech: ['partofspeech', 'part of speech', 'pos', 'tu loai', 'loai tu', 'word class'],
  synonyms: ['synonyms', 'synonym', 'dong nghia', 'tu dong nghia'],
};

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toLowerCase();

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  if (firstLine.includes('\t')) return '\t';
  if (firstLine.includes(';') && !firstLine.includes(',')) return ';';
  return ',';
}

/** Splits CSV text into rows of cells. Blank lines are dropped. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

/** Maps a header row to field positions, or returns null when the row is data. */
function headerColumns(row: string[]): Partial<Record<keyof CardFields, number>> | null {
  const columns: Partial<Record<keyof CardFields, number>> = {};
  row.forEach((cell, index) => {
    const name = plain(cell);
    for (const field of CARD_FIELDS) {
      if (columns[field] === undefined && HEADER_NAMES[field].includes(name)) columns[field] = index;
    }
  });
  return columns.word === undefined ? null : columns;
}

export interface CsvCards {
  cards: CardFields[];
  /** Rows without a word, or with a field longer than the database allows. */
  invalid: number;
}

export function cardsFromCsv(text: string): CsvCards {
  const rows = parseCsv(text);
  const header = rows.length > 0 ? headerColumns(rows[0]) : null;
  const columns =
    header ?? Object.fromEntries(POSITIONAL.map((field, index) => [field, index] as const));
  const cards: CardFields[] = [];
  let invalid = 0;

  for (const row of header ? rows.slice(1) : rows) {
    const card = Object.fromEntries(
      CARD_FIELDS.map((field) => {
        const index = columns[field];
        return [field, index === undefined ? '' : (row[index] ?? '').trim()];
      }),
    ) as unknown as CardFields;
    const tooLong = CARD_FIELDS.some((field) => card[field].length > FIELD_LIMITS[field]);
    if (card.word === '' || tooLong) invalid++;
    else cards.push(card);
  }
  return { cards, invalid };
}

function quote(value: string): string {
  return /[",\r\n]/.test(value) || value !== value.trim() ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV with a header row, in the same column order the importer reads without a header. */
export function cardsToCsv(cards: CardFields[]): string {
  const lines = [CARD_FIELDS.join(','), ...cards.map((card) => CARD_FIELDS.map((f) => quote(card[f])).join(','))];
  return `﻿${lines.join('\r\n')}\r\n`;
}
