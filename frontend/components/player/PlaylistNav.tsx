"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type Folder, listFolders, listTracks, type Track } from "@/lib/api";
import { playlistOf } from "@/lib/sort";
import { Badge } from "../ui/Badge";
import { buttonClass } from "../ui/button-styles";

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
        <span className="flex flex-wrap items-center gap-1.5 text-ink-muted">
          Thư mục: <span className="font-semibold text-ink">{folder.name}</span>
          {folder.level && <Badge tone="honey">{folder.level}</Badge>}
          {index >= 0 && <span className="tabular-nums">· bài {index + 1}/{siblings.length}</span>}
        </span>
      )}
      <span className="ml-auto flex gap-2">
        {prev && (
          <Link href={`/listen/${prev.id}`} className={buttonClass({ size: "sm", pill: true, className: "max-w-56" })} title={prev.title}>
            <span className="truncate">← {prev.title}</span>
          </Link>
        )}
        {next && (
          <Link href={`/listen/${next.id}`} className={buttonClass({ size: "sm", pill: true, className: "max-w-56" })} title={next.title}>
            <span className="truncate">{next.title} →</span>
          </Link>
        )}
      </span>
    </nav>
  );
}
