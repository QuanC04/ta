"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { useListenData } from "@/hooks/useListenData";
import type { PlaybackSnapshot } from "@/hooks/usePlaybackSave";
import { audioSrc, saveProgress } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { transcriptHref } from "@/lib/search";
import { AudioPlayer } from "./AudioPlayer";
import { PlaylistNav } from "./player/PlaylistNav";
import { TranscriptWorkspace } from "./transcripts/TranscriptWorkspace";
import { BackLink } from "./ui/BackLink";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Notice } from "./ui/Notice";

/** `startAt`: seconds to start from and play (a link to one line, from a search); else where it was left. */
export function ListenView({ id, startAt = null }: { id: string; startAt?: number | null }) {
  const trackId = Number(id);
  const editing = useSearchParams().get("edit") === "transcript";
  const { track: trackRequest, transcript, playerTranscript } = useListenData(trackId);
  const { data: track, setData: setTrack } = trackRequest;
  const [resume, setResume] = useState<PlaybackSnapshot | null>(null);
  const [saveError, setSaveError] = useState(false);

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
      if (track && track.durationSec === null) {
        setTrack({ ...track, durationSec });
        saveProgress(trackId, { durationSec }).catch(() => {});
      }
    },
    [track, trackId, setTrack],
  );

  if (!Number.isSafeInteger(trackId) || trackId <= 0) return <Notice>Không tìm thấy bài nghe.</Notice>;

  // Native history changes the view without fetching another Next.js page or remounting ListenView.
  const edit = (snapshot: PlaybackSnapshot) => {
    setResume(snapshot);
    window.history.pushState({ fromPlayer: true }, "", transcriptHref(trackId));
    window.scrollTo(0, 0);
  };
  const closeEditor = () => {
    if (window.history.state?.fromPlayer) window.history.back();
    else window.history.replaceState(null, "", `/listen/${trackId}`);
  };
  const back = editing ? (
    <BackLink href={`/listen/${trackId}`} onBack={closeEditor}>Về trang nghe</BackLink>
  ) : (
    <BackLink href="/">Thư viện bài nghe</BackLink>
  );

  if (!track || (editing && (transcript.data === undefined || transcript.error))) {
    const request = !track ? trackRequest : transcript;
    return (
      <div className="flex flex-col items-start gap-4">
        {back}
        {request.error ? (
          <>
            <Notice>{request.error}</Notice>
            <Button onClick={request.retry}>Thử lại</Button>
          </>
        ) : (
          <p role="status" className="text-ink-muted">{track ? "Đang tải lời thoại…" : "Đang tải bài nghe…"}</p>
        )}
      </div>
    );
  }

  if (editing && transcript.data !== undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <TranscriptWorkspace
          track={track}
          initialTranscript={transcript.data}
          onTranscriptChange={transcript.setData}
          onDuration={onDuration}
          onBack={closeEditor}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {back}
      <AudioPlayer
        key={track.id}
        transcript={playerTranscript}
        onEditTranscript={edit}
        trackId={track.id}
        trackTitle={track.title}
        src={audioSrc(track)}
        initialPosition={resume?.positionSec ?? startAt ?? track.positionSec}
        autoPlay={resume === null && startAt !== null}
        initialRate={resume?.playbackRate ?? track.playbackRate}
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
    </div>
  );
}
