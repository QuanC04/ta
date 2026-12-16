"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlaybackSnapshot } from "@/hooks/usePlaybackSave";
import { ApiError, audioSrc, getTrack, saveProgress, type Track } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { AudioPlayer } from "./AudioPlayer";
import { PlaylistNav } from "./player/PlaylistNav";
import { BackLink } from "./ui/BackLink";
import { Badge } from "./ui/Badge";
import { Notice } from "./ui/Notice";

/** `startAt`: seconds to start from and play (a link to one line, from a search); else where it was left. */
export function ListenView({ id, startAt = null }: { id: string; startAt?: number | null }) {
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
    <div className="flex flex-col gap-5">
      <BackLink href="/">Thư viện bài nghe</BackLink>

      {error && <Notice>{error}</Notice>}

      {!error && !track && <p className="text-ink-muted">Đang tải bài nghe…</p>}

      {track && (
        <AudioPlayer
          key={track.id}
          trackId={track.id}
          trackTitle={track.title}
          src={audioSrc(track)}
          initialPosition={startAt ?? track.positionSec}
          autoPlay={startAt !== null}
          initialRate={track.playbackRate}
          onDuration={onDuration}
          onSave={onSave}
          header={
            <>
              <header>
                <h1 className="text-3xl font-semibold tracking-tight">{track.title}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  {track.originalName} · {formatBytes(track.sizeBytes)}
                  {saveError && <Badge tone="honey">chưa lưu được tiến độ</Badge>}
                </p>
              </header>
              <PlaylistNav track={track} />
            </>
          }
        />
      )}
    </div>
  );
}
