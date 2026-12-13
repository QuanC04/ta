const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

/** "Unit 2" before "Unit 10": the order of a folder used as a playlist. */
export function byTitle<T extends { title: string }>(a: T, b: T): number {
  return collator.compare(a.title, b.title);
}

/** Tracks of one folder in playlist order; `folderId` null means "no folder". */
export function playlistOf<T extends { title: string; folderId: number | null }>(tracks: T[], folderId: number | null): T[] {
  return tracks.filter((t) => t.folderId === folderId).sort(byTitle);
}
