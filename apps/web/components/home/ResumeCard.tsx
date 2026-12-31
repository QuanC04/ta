"use client";

import { useEffect, useState } from "react";
import { listTracks, type Track } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { resumeCandidate } from "@/lib/sort";
import { ButtonLink } from "../ui/ButtonLink";
import { Card } from "../ui/Card";

/** The big home card: the track left part-way, with one button to go on listening. */
export function ResumeCard({ className = "" }: { className?: string }) {
  const [track, setTrack] = useState<Track | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    listTracks().then(
      (tracks) => !cancelled && setTrack(resumeCandidate(tracks)),
      () => !cancelled && setTrack(null), // the library below shows connection errors
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const done = track?.durationSec ? Math.min(1, track.positionSec / track.durationSec) : 0;

  return (
    <Card tone={track ? "accent" : "surface"} padding="lg" className={`flex flex-col gap-3 ${className}`}>
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Đang nghe dở</p>
      {track === undefined && <p className="text-ink-muted">Đang tải…</p>}
      {track === null && (
        <p className="text-ink-muted">Chưa có bài nào đang nghe dở. Tải MP3 lên bên dưới rồi bắt đầu nghe nhé.</p>
      )}
      {track && (
        <>
          <h2 className="font-heading text-2xl leading-snug font-semibold">{track.title}</h2>
          <div className="flex flex-col gap-1.5">
            <div className="h-2.5 overflow-hidden rounded-full bg-surface/70 shadow-well">
              <div className="h-full rounded-full bg-accent-strong" style={{ width: `${done * 100}%` }} />
            </div>
            <p className="flex flex-wrap justify-between gap-2 text-sm text-ink-muted">
              <span className="font-mono tabular-nums">
                {formatTime(track.positionSec)}
                {track.durationSec ? ` / ${formatTime(track.durationSec)}` : ""}
              </span>
              {track.durationSec ? (
                <span>
                  đã nghe <b className="text-ink">{Math.round(done * 100)}%</b> · còn{" "}
                  <span className="font-mono tabular-nums">{formatTime(track.durationSec - track.positionSec)}</span>
                </span>
              ) : null}
            </p>
          </div>
          <ButtonLink href={`/listen/${track.id}`} variant="primary" size="lg" pill className="mt-auto self-start">
            ▶ Nghe tiếp
          </ButtonLink>
        </>
      )}
    </Card>
  );
}
