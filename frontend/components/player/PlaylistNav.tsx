"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type Folder, listFolders, listTracks, type Track } from "@/lib/api";
import { playlistOf } from "@/lib/sort";

/** Folder name plus previous / next track of the same folder, in title order. */
export function PlaylistNav({ track }: { track: Track }) {
  const [siblings, setSiblings] = useState<Track[]>([]);
  const [folder, setFolder] = useState<Folder | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTracks(), listFolders()])
      .then(([tracks, folders]) => {
        if (cancelled) return;
        setSiblings(playlistOf(tracks, track.folderId));
        setFolder(folders.find((f) => f.id === track.folderId) ?? null);
      })
      .catch(() => {}); // navigation is a convenience: hide it on error
    return () => {
      cancelled = true;
    };
  }, [track.folderId]);

  const index = siblings.findIndex((t) => t.id === track.id);
  const prev = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
  if (!folder && siblings.length < 2) return null;

  return (
    <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {folder && (
        <span className="text-zinc-500">
          Thư mục: <span className="font-medium text-zinc-700 dark:text-zinc-300">{folder.name}</span>
          {folder.level && <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">{folder.level}</span>}
          {index >= 0 && <span className="ml-2 tabular-nums">· bài {index + 1}/{siblings.length}</span>}
        </span>
      )}
      <span className="ml-auto flex gap-2">
        {prev && (
          <Link href={`/listen/${prev.id}`} className="max-w-56 truncate rounded-lg border border-zinc-200 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800" title={prev.title}>
            ← {prev.title}
          </Link>
        )}
        {next && (
          <Link href={`/listen/${next.id}`} className="max-w-56 truncate rounded-lg border border-zinc-200 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800" title={next.title}>
            {next.title} →
          </Link>
        )}
      </span>
    </nav>
  );
}
