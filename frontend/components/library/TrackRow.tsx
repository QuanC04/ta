"use client";

import Link from "next/link";
import { useState } from "react";
import type { Folder, Track, TranscriptSummary } from "@/lib/api";
import { formatBytes, formatTime } from "@/lib/format";

interface TrackRowProps {
  track: Track;
  folders: Folder[];
  transcript?: TranscriptSummary;
  onRename: (track: Track, title: string) => Promise<void>;
  onMove: (track: Track, folderId: number | null) => Promise<void>;
  onDelete: (track: Track) => Promise<void>;
}

export function TrackRow({ track, folders, transcript, onRename, onMove, onDelete }: TrackRowProps) {
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(track.title);
  const done = track.durationSec ? Math.min(1, track.positionSec / track.durationSec) : 0;

  const submitRename = async () => {
    const next = title.trim();
    setRenaming(false);
    if (next && next !== track.title) await onRename(track, next);
    else setTitle(track.title);
  };

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            autoFocus
            value={title}
            maxLength={255}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void submitRename()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setTitle(track.title);
                setRenaming(false);
              }
            }}
            aria-label="Tên bài"
            className="w-full rounded-md border border-indigo-400 bg-transparent px-2 py-0.5 font-medium outline-none"
          />
        ) : (
          <Link href={`/listen/${track.id}`} className="block truncate font-medium hover:text-indigo-600 dark:hover:text-indigo-400">
            {track.title}
          </Link>
        )}
        <p className="text-sm text-zinc-500">
          {track.durationSec ? formatTime(track.durationSec) : "—"} · {formatBytes(track.sizeBytes)}
          {track.positionSec > 0 && ` · nghe đến ${formatTime(track.positionSec)}`}
          {transcript && (
            <Link
              href={`/listen/${track.id}/transcript`}
              title={transcript.label ?? undefined}
              className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                transcript.syncedCount === transcript.lineCount
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
              }`}
            >
              {transcript.syncedCount === transcript.lineCount
                ? "Có lời thoại"
                : `Lời thoại · khớp ${transcript.syncedCount}/${transcript.lineCount}`}
            </Link>
          )}
        </p>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div className="h-full bg-indigo-500" style={{ width: `${done * 100}%` }} />
        </div>
      </div>

      {folders.length > 0 && (
        <select
          value={track.folderId ?? ""}
          onChange={(e) => void onMove(track, e.target.value ? Number(e.target.value) : null)}
          aria-label="Thư mục"
          className="w-32 shrink-0 truncate rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
        >
          <option value="">Chưa xếp</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={() => setRenaming(true)}
        className="shrink-0 rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        Đổi tên
      </button>
      <button
        type="button"
        onClick={() => void onDelete(track)}
        className="shrink-0 rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
      >
        Xóa
      </button>
    </li>
  );
}
