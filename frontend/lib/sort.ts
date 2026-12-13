const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

/** "Unit 2" before "Unit 10": the order of a folder used as a playlist. */
export function byTitle<T extends { title: string }>(a: T, b: T): number {
  return collator.compare(a.title, b.title);
}

/** Tracks of one folder in playlist order; `folderId` null means "no folder". */
export function playlistOf<T extends { title: string; folderId: number | null }>(tracks: T[], folderId: number | null): T[] {
  return tracks.filter((t) => t.folderId === folderId).sort(byTitle);
}

/** How close to the end a track counts as finished rather than "in progress". */
const FINISHED_MARGIN_SEC = 5;

/** The track to resume: the one played most recently that was left part-way through. */
export function resumeCandidate<
  T extends { positionSec: number; durationSec: number | null; lastPlayedAt: string | null },
>(tracks: T[]): T | null {
  const unfinished = tracks.filter(
    (t) =>
      t.lastPlayedAt !== null &&
      t.positionSec > 0 &&
      (t.durationSec === null || t.positionSec < t.durationSec - FINISHED_MARGIN_SEC),
  );
  unfinished.sort((a, b) => Date.parse(b.lastPlayedAt!) - Date.parse(a.lastPlayedAt!));
  return unfinished[0] ?? null;
}
