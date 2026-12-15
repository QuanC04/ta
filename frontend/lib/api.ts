/** Calls to the NestJS backend. Base URL comes from NEXT_PUBLIC_API_URL (see .env.example). */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export interface Track {
  id: number;
  title: string;
  originalName: string;
  sizeBytes: number;
  durationSec: number | null;
  positionSec: number;
  playbackRate: number;
  folderId: number | null;
  createdAt: string;
  lastPlayedAt: string | null;
  audioUrl: string;
}

export interface ProgressUpdate {
  positionSec?: number;
  playbackRate?: number;
  durationSec?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const OFFLINE_MESSAGE = `Không kết nối được backend (${API_URL}). Backend đã chạy chưa?`;

/** Messages that replace the default ones for some statuses, per call. */
type StatusMessages = Partial<Record<number, string>>;

function messageFor(status: number, body: unknown, custom?: StatusMessages): string {
  const own = custom?.[status];
  if (own) return own;
  if (status === 404) return "Không tìm thấy bài nghe.";
  if (status === 413) return "File quá lớn.";
  if (status === 409) return "Tên này đã tồn tại.";
  if (status === 415) return "File không phải MP3 hợp lệ.";
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.join(", ");
  return `Lỗi máy chủ (${status}).`;
}

async function request<T>(path: string, init?: RequestInit, messages?: StatusMessages): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(messageFor(res.status, body, messages), res.status);
  return body as T;
}

/** For <audio>: the API route, which serves the MP3 or redirects to a signed R2 link. */
export function audioSrc(track: Pick<Track, "audioUrl">): string {
  return `${API_URL}${track.audioUrl}`;
}

/**
 * A URL to fetch() a track's MP3 bytes from (the waveform needs them): the signed R2 link itself,
 * since fetching through the API's redirect would reach R2 with `Origin: null`, which its CORS refuses.
 */
export async function audioFetchUrl(trackId: number): Promise<string> {
  const { url } = await request<{ url: string }>(`/tracks/${trackId}/audio/link`, { cache: "no-store" });
  return /^https?:\/\//i.test(url) ? url : `${API_URL}${url}`;
}

export const listTracks = () => request<Track[]>("/tracks", { cache: "no-store" });

export const getTrack = (id: number) => request<Track>(`/tracks/${id}`, { cache: "no-store" });

export const deleteTrack = (id: number) => request<void>(`/tracks/${id}`, { method: "DELETE" });

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Rename and/or move to a folder (`folderId: null` takes it out of its folder). */
export const updateTrack = (id: number, changes: { title?: string; folderId?: number | null }) =>
  request<Track>(`/tracks/${id}`, json("PATCH", changes));

// --- Folders -------------------------------------------------------------------

export interface Folder {
  id: number;
  name: string;
  level: string | null;
  trackCount: number;
  createdAt: string;
}

export const listFolders = () => request<Folder[]>("/folders", { cache: "no-store" });

export const createFolder = (name: string, level?: string) =>
  request<Folder>("/folders", json("POST", { name, level: level || null }));

export const updateFolder = (id: number, changes: { name?: string; level?: string | null }) =>
  request<Folder>(`/folders/${id}`, json("PATCH", changes));

export const deleteFolder = (id: number) => request<void>(`/folders/${id}`, { method: "DELETE" });

// --- Bookmarks -----------------------------------------------------------------

export interface Bookmark {
  id: number;
  trackId: number;
  timeSec: number;
  note: string;
  createdAt: string;
}

export const listBookmarks = (trackId: number) =>
  request<Bookmark[]>(`/tracks/${trackId}/bookmarks`, { cache: "no-store" });

export const createBookmark = (trackId: number, timeSec: number, note = "") =>
  request<Bookmark>(`/tracks/${trackId}/bookmarks`, json("POST", { timeSec, note }));

export const updateBookmark = (id: number, changes: { timeSec?: number; note?: string }) =>
  request<Bookmark>(`/bookmarks/${id}`, json("PATCH", changes));

export const deleteBookmark = (id: number) => request<void>(`/bookmarks/${id}`, { method: "DELETE" });

// --- Waveform ------------------------------------------------------------------

export interface StoredWaveform {
  pointsPerSec: number;
  /** base64, one byte (0-255) per point */
  peaks: string;
}

/** null when the waveform has not been computed yet. */
export async function getWaveform(trackId: number): Promise<StoredWaveform | null> {
  try {
    return await request<StoredWaveform>(`/tracks/${trackId}/waveform`, { cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export const saveWaveform = (trackId: number, data: StoredWaveform) =>
  request<StoredWaveform>(`/tracks/${trackId}/waveform`, json("PUT", data));

/** keepalive lets the request finish while the page is closing. */
export const saveProgress = (id: number, changes: ProgressUpdate, keepalive = false) =>
  request<Track>(`/tracks/${id}/progress`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
    keepalive,
  });

/**
 * A new track, or (`duplicate`) the track that already has these exact bytes: the same MP3 is
 * never stored twice. `moved`: that track had no folder and was put in the upload's folder.
 */
export type UploadedTrack = Track & { duplicate?: boolean; moved?: boolean };

/** Uploads with XMLHttpRequest, which (unlike fetch) reports upload progress. */
export function uploadTrack(
  file: File,
  options: { folderId?: number | null; onProgress?: (fraction: number) => void } = {},
): Promise<UploadedTrack> {
  const { folderId, onProgress } = options;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    if (folderId) form.append("folderId", String(folderId));
    form.append("file", file);

    xhr.open("POST", `${API_URL}/tracks`);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as UploadedTrack);
      else reject(new ApiError(messageFor(xhr.status, xhr.response), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError(OFFLINE_MESSAGE, 0));
    xhr.send(form);
  });
}

// --- Transcripts ---------------------------------------------------------------

export interface TranscriptLine {
  speaker: string | null;
  text: string;
  /** null until the line is synced with the audio */
  startSec: number | null;
  endSec: number | null;
}

export interface Transcript {
  trackId: number;
  /** where the text came from in the book, e.g. "CD1 Track 3" */
  label: string | null;
  updatedAt: string;
  lines: (TranscriptLine & { position: number })[];
}

export interface TranscriptSummary {
  trackId: number;
  label: string | null;
  lineCount: number;
  syncedCount: number;
}

export const listTranscriptSummaries = () => request<TranscriptSummary[]>("/transcripts", { cache: "no-store" });

/** null when the track has no transcript yet. */
export async function getTranscript(trackId: number): Promise<Transcript | null> {
  try {
    return await request<Transcript>(`/tracks/${trackId}/transcript`, { cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export const saveTranscript = (trackId: number, label: string | null, lines: TranscriptLine[]) =>
  request<Transcript>(`/tracks/${trackId}/transcript`, json("PUT", { label, lines }));

export const deleteTranscript = (trackId: number) =>
  request<void>(`/tracks/${trackId}/transcript`, { method: "DELETE" });

// --- Auto sync with Whisper ------------------------------------------------------

export interface AlignedLine {
  startSec: number | null;
  /** Only the last line gets an end; the others end where the next one starts. */
  endSec: number | null;
  /** Share of the line's words Whisper heard the same (0-1). */
  confidence: number;
}

export interface AlignResult {
  /** One per line sent, in the same order. */
  lines: AlignedLine[];
  model: string;
  heardWords: number;
  /** 0 when the words Whisper heard last time were reused. */
  elapsedSec: number;
  cached: boolean;
}

export interface AlignmentStatus {
  installed: boolean;
  model: string;
  /** Usual seconds of work per second of audio (whisper.cpp or Workers AI); missing from older backends. */
  secondsPerAudioSecond?: number;
}

/** 429 from Workers AI: too many requests this minute, or the free allocation of the day is used up. */
const WORKERS_AI_LIMIT = "Đã hết lượt dùng Cloudflare Workers AI (trong phút này hoặc phần miễn phí của hôm nay). Thử lại sau.";

export const getAlignmentStatus = () => request<AlignmentStatus>("/alignment", { cache: "no-store" });

/** Start times for these line texts; takes a minute or more when Whisper must listen to the track. */
export const alignTranscript = (trackId: number, lines: string[], force: boolean, signal?: AbortSignal) =>
  request<AlignResult>(`/tracks/${trackId}/align`, { ...json("POST", { lines, force }), signal }, {
    503: "Whisper chưa được cài trên máy chạy backend: chạy backend\\scripts\\install-whisper.ps1, hoặc đặt WORKERS_AI_TOKEN trong backend/.env để dùng Cloudflare Workers AI, rồi khởi động lại backend.",
    429: WORKERS_AI_LIMIT,
    409: "Whisper đang nghe một bài khác, đợi xong rồi thử lại.",
    500: "Whisper không xử lý được bài này (xem log của backend).",
    400: "Lời thoại quá dài hoặc không hợp lệ để tự khớp.",
  });

/** A word as Whisper wrote it (punctuation and capitals kept). */
export interface HeardWord {
  text: string;
  startSec: number;
  endSec: number;
}

export interface TranscribeResult {
  words: HeardWord[];
  model: string;
  /** 0 when the words Whisper heard last time were reused. */
  elapsedSec: number;
  cached: boolean;
}

/** The words Whisper hears in the track, to build a transcript from; takes a minute or more the first time. */
export const transcribeTrack = (trackId: number, force: boolean, signal?: AbortSignal) =>
  request<TranscribeResult>(`/tracks/${trackId}/transcribe`, { ...json("POST", { force }), signal }, {
    503: "Whisper chưa được cài trên máy chạy backend: chạy backend\\scripts\\install-whisper.ps1, hoặc đặt WORKERS_AI_TOKEN trong backend/.env để dùng Cloudflare Workers AI, rồi khởi động lại backend.",
    429: WORKERS_AI_LIMIT,
    409: "Whisper đang nghe một bài khác, đợi xong rồi thử lại.",
    500: "Whisper không xử lý được bài này (xem log của backend).",
  });

export interface WordTimes {
  /** What heard the track, or null when nothing has yet (no word times then). */
  model: string | null;
  /**
   * One per saved line (none when model is null); in each, one per word of its text split at
   * spaces (splitWords): [startSec, endSec], or null where Whisper heard nothing in its place.
   */
  lines: ([number, number] | null)[][];
}

/** When each word of the saved transcript is said, from what Whisper heard when it was synced (never runs Whisper). */
export const getWordTimes = (trackId: number) =>
  request<WordTimes>(`/tracks/${trackId}/word-times`, { cache: "no-store" });

// --- Folder documents (PDF read-outs) ----------------------------------------------

export interface DocumentPage {
  page: number;
  source: "text" | "ocr";
  lines: string[];
}

/** Lines from `start` (counted over all pages) up to the next segment's start. */
export interface DocumentSegment {
  start: number;
  trackId: number | null;
  skip: boolean;
  label: string | null;
}

export interface DocumentContent {
  pages: DocumentPage[];
  segments: DocumentSegment[];
}

export interface FolderDocumentSummary {
  id: number;
  folderId: number;
  fileName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderDocument extends FolderDocumentSummary {
  content: DocumentContent;
}

export const listFolderDocuments = (folderId: number) =>
  request<FolderDocumentSummary[]>(`/folders/${folderId}/documents`, { cache: "no-store" });

export const createFolderDocument = (folderId: number, fileName: string, content: DocumentContent) =>
  request<FolderDocument>(`/folders/${folderId}/documents`, json("POST", { fileName, content }));

export const getFolderDocument = (id: number) => request<FolderDocument>(`/documents/${id}`, { cache: "no-store" });

export const updateFolderDocument = (id: number, content: DocumentContent) =>
  request<FolderDocument>(`/documents/${id}`, json("PUT", { content }));

export const deleteFolderDocument = (id: number) => request<void>(`/documents/${id}`, { method: "DELETE" });

// --- Stats ---------------------------------------------------------------------

export interface Stats {
  today: string;
  todaySec: number;
  totalSec: number;
  activeDays: number;
  currentStreak: number;
  bestStreak: number;
  days: { day: string; seconds: number }[];
  topTracks: { trackId: number; title: string; seconds: number }[];
}

/** The learner's local calendar day, "YYYY-MM-DD". */
export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const getStats = () => request<Stats>(`/stats?today=${localDay()}`, { cache: "no-store" });

export const recordListening = (trackId: number, seconds: number, keepalive = false) =>
  request<void>("/stats/listening", {
    ...json("POST", { trackId, day: localDay(), seconds }),
    keepalive,
  });

// --- Vocabulary (flashcards) -------------------------------------------------

export interface Deck {
  id: number;
  name: string;
  trackId: number | null;
  trackTitle: string | null;
  cardCount: number;
  newCount: number;
  dueCount: number;
  createdAt: string;
}

export interface CardFields {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  note: string;
  /** "noun", "phrasal verb"... */
  partOfSpeech: string;
  /** Comma separated: "arrange, sort out". */
  synonyms: string;
}

export interface Card extends CardFields {
  id: number;
  deckId: number;
  deckName: string;
  trackId: number | null;
  clipStartSec: number | null;
  clipEndSec: number | null;
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  /** Local day the card is due again; null for a new card. */
  dueDay: string | null;
  createdAt: string;
}

export type Rating = "again" | "hard" | "good" | "easy";

export interface ReviewQueueCard extends Card {
  /** Days until the next review for each answer. */
  preview: Record<Rating, number>;
}

export interface ReviewQueue {
  today: string;
  dueCount: number;
  newCount: number;
  newTotal: number;
  cards: ReviewQueueCard[];
}

export interface NewCard extends Partial<CardFields> {
  deckId: number;
  word: string;
  trackId?: number | null;
  clipStartSec?: number | null;
  clipEndSec?: number | null;
}

export interface ImportResult {
  added: number;
  duplicates: number;
  invalid: number;
}

const DECK_MESSAGES: StatusMessages = { 404: "Không tìm thấy bộ thẻ.", 409: "Đã có bộ thẻ tên này." };
const CARD_MESSAGES: StatusMessages = { 404: "Không tìm thấy thẻ hoặc bộ thẻ.", 409: "Từ này đã có trong bộ thẻ." };

export const listDecks = () => request<Deck[]>(`/decks?today=${localDay()}`, { cache: "no-store" });

export const getDeck = (id: number) =>
  request<Deck>(`/decks/${id}?today=${localDay()}`, { cache: "no-store" }, DECK_MESSAGES);

export const createDeck = (name: string, trackId: number | null = null) =>
  request<{ id: number; name: string; trackId: number | null }>("/decks", json("POST", { name, trackId }), DECK_MESSAGES);

export const updateDeck = (id: number, changes: { name?: string; trackId?: number | null }) =>
  request<void>(`/decks/${id}`, json("PATCH", changes), DECK_MESSAGES);

export const deleteDeck = (id: number) => request<void>(`/decks/${id}`, { method: "DELETE" }, DECK_MESSAGES);

export const listDeckCards = (deckId: number) =>
  request<Card[]>(`/decks/${deckId}/cards`, { cache: "no-store" }, DECK_MESSAGES);

export const listTrackCards = (trackId: number) =>
  request<Card[]>(`/cards?trackId=${trackId}`, { cache: "no-store" });

export const createCard = (card: NewCard) => request<Card>("/cards", json("POST", card), CARD_MESSAGES);

export const updateCard = (id: number, changes: Partial<Omit<NewCard, "word">> & { word?: string }) =>
  request<Card>(`/cards/${id}`, json("PATCH", changes), CARD_MESSAGES);

export const deleteCard = (id: number) => request<void>(`/cards/${id}`, { method: "DELETE" }, CARD_MESSAGES);

export const getReviewQueue = (deckId?: number) =>
  request<ReviewQueue>(
    `/review?today=${localDay()}${deckId ? `&deckId=${deckId}` : ""}`,
    { cache: "no-store" },
    DECK_MESSAGES,
  );

export const reviewCard = (id: number, rating: Rating) =>
  request<Card>(`/cards/${id}/review`, json("POST", { rating, day: localDay() }), CARD_MESSAGES);

export const importDeckCsv = (deckId: number, csv: string) =>
  request<ImportResult>(`/decks/${deckId}/import`, json("POST", { csv }), {
    ...DECK_MESSAGES,
    413: "File quá lớn (tối đa khoảng 1 MB).",
    400: "File không có thẻ nào (cần ít nhất cột từ).",
  });

/** Plain link: the server answers with a CSV attachment. */
export const deckExportUrl = (deckId: number) => `${API_URL}/decks/${deckId}/export`;

/** What the dictionary knows about a word (GET /dictionary). */
export interface WordInfo {
  word: string;
  /** IPA between slashes, always from the dictionary; "" when it has none. */
  phonetic: string;
  partOfSpeech: string;
  /** Vietnamese; only Gemini gives one. */
  meaning: string;
  example: string;
  synonyms: string[];
  /** Where the meaning, example and synonyms came from. */
  source: "gemini" | "dictionary";
}

/** `context` is the sentence the word came from, to pick the meaning used there. */
export const lookupWord = (word: string, context = "", signal?: AbortSignal) =>
  request<WordInfo>(
    `/dictionary?${new URLSearchParams(context ? { word, context } : { word })}`,
    { signal },
    { 404: "Không tìm thấy từ này trong từ điển.", 400: "Chỉ tra được từ hoặc cụm từ tiếng Anh." },
  );
