/** Searching the library: track titles here in the browser, transcript lines on the server. */

/** Fewest characters searched for in the transcripts (the API refuses fewer). */
export const TRANSCRIPT_SEARCH_MIN = 2;
/** Wait after the last key before asking the server, so typing a word is one request. */
export const TRANSCRIPT_SEARCH_DELAY_MS = 300;
/** As many lines as one search answers with (SEARCH_LIMIT on the server). */
export const TRANSCRIPT_SEARCH_LIMIT = 50;

/** Text as compared in a title search: any case, Vietnamese accents ignored ("bai" finds "Bài"). */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export const matchesTitle = (title: string, query: string) => foldText(title).includes(foldText(query.trim()));

export const transcriptHref = (trackId: number) => `/listen/${trackId}?edit=transcript`;

/** The listen page, starting at `startSec` (a line found in a transcript) and playing from there. */
export function listenHref(trackId: number, startSec: number | null): string {
  if (startSec === null) return `/listen/${trackId}`;
  return `/listen/${trackId}?t=${Math.max(0, Math.floor(startSec * 10) / 10)}`;
}

/** The `t` of a listen link as seconds, or null when it is missing or not a time. */
export function parseStartParam(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw.trim() === "") return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}
