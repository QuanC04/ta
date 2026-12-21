"use client";

import Link from "next/link";
import { useState } from "react";
import type { DictationProgress, Folder, Track, TranscriptSummary } from "@/lib/api";
import { formatBytes, formatTime } from "@/lib/format";
import { transcriptHref } from "@/lib/search";
import { Badge } from "../ui/Badge";
import { DictationBadge } from "./DictationBadge";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";

interface TrackRowProps {
  track: Track;
  folders: Folder[];
  transcript?: TranscriptSummary;
  dictation?: DictationProgress;
  onRename: (track: Track, title: string) => Promise<void>;
  onMove: (track: Track, folderId: number | null) => Promise<void>;
  onDelete: (track: Track) => Promise<void>;
}

export function TrackRow({ track, folders, transcript, dictation, onRename, onMove, onDelete }: TrackRowProps) {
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:flex-nowrap">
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
            className={`w-full ${fieldClass} font-semibold`}
          />
        ) : (
          <Link href={`/listen/${track.id}`} className="block truncate font-semibold underline-offset-2 hover:underline">
            {track.title}
          </Link>
        )}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
          <span>
          {track.durationSec ? formatTime(track.durationSec) : "—"} · {formatBytes(track.sizeBytes)}
          {track.positionSec > 0 && ` · nghe đến ${formatTime(track.positionSec)}`}
          </span>
          {transcript && (
            <Link href={transcriptHref(track.id)} title={transcript.label ?? undefined} className="hover:opacity-80">
              <Badge tone={transcript.syncedCount === transcript.lineCount ? "success" : "honey"}>
                {transcript.syncedCount === transcript.lineCount
                  ? "Có lời thoại"
                  : `Lời thoại · khớp ${transcript.syncedCount}/${transcript.lineCount}`}
              </Badge>
            </Link>
          )}
          {dictation && <DictationBadge progress={dictation} />}
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken shadow-well">
          <div className="h-full rounded-full bg-accent" style={{ width: `${done * 100}%` }} />
        </div>
      </div>

      {folders.length > 0 && (
        <select
          value={track.folderId ?? ""}
          onChange={(e) => void onMove(track, e.target.value ? Number(e.target.value) : null)}
          aria-label="Thư mục"
          className={`w-32 shrink-0 truncate ${fieldClass} py-1 text-ink-muted`}
        >
          <option value="">Chưa xếp</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setRenaming(true)}>
        Đổi tên
      </Button>
      <Button variant="danger" size="sm" className="shrink-0" onClick={() => void onDelete(track)}>
        Xóa
      </Button>
    </li>
  );
}
