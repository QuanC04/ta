"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, audioSrc, getTrack, saveProgress, type Track } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { AudioPlayer, type PlaybackSnapshot } from "./AudioPlayer";
import { PlaylistNav } from "./player/PlaylistNav";

export function ListenView({ id }: { id: string }) {
  const trackId = Number(id);
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(
    Number.isInteger(trackId) && trackId > 0 ? null : "Không tìm thấy bài nghe.",
  );
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    if (!Number.isInteger(trackId) || trackId <= 0) return;
    let cancelled = false;
    getTrack(trackId)
      .then((t) => !cancelled && setTrack(t))
      .catch((e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."));
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const onSave = useCallback(
    (snapshot: PlaybackSnapshot, keepalive: boolean) => {
      saveProgress(trackId, snapshot, keepalive)
        .then(() => setSaveError(false))
        .catch(() => setSaveError(true));
    },
    [trackId],
  );

  const onDuration = useCallback(
    (durationSec: number) => {
      if (track && track.durationSec === null) saveProgress(trackId, { durationSec }).catch(() => {});
    },
    [track, trackId],
  );

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← Thư viện bài nghe
      </Link>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      {!error && !track && <p className="text-zinc-500">Đang tải bài nghe…</p>}

      {track && (
        <article className="flex flex-col gap-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <header>
            <h1 className="text-2xl font-semibold tracking-tight">{track.title}</h1>
            <p className="mt-1 text-sm text-zinc-500">
              {track.originalName} · {formatBytes(track.sizeBytes)}
              {saveError && <span className="ml-2 text-amber-600">· chưa lưu được tiến độ</span>}
            </p>
          </header>
          <PlaylistNav track={track} />
          <AudioPlayer
            key={track.id}
            trackId={track.id}
            trackTitle={track.title}
            src={audioSrc(track)}
            initialPosition={track.positionSec}
            initialRate={track.playbackRate}
            onDuration={onDuration}
            onSave={onSave}
          />
        </article>
      )}
    </div>
  );
}
