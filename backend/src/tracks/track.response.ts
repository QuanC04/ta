import type { Track } from '../db/schema.js';

/** What the API returns for a track: never the stored file name or path. */
export interface TrackResponse {
  id: number;
  title: string;
  originalName: string;
  sizeBytes: number;
  durationSec: number | null;
  positionSec: number;
  playbackRate: number;
  folderId: number | null;
  createdAt: string;
  lastPlayedAt: string | null;
  audioUrl: string;
}

export function toTrackResponse(track: Track): TrackResponse {
  return {
    id: track.id,
    title: track.title,
    originalName: track.originalName,
    sizeBytes: track.sizeBytes,
    durationSec: track.durationSec,
    positionSec: track.positionSec,
    playbackRate: track.playbackRate,
    folderId: track.folderId,
    createdAt: track.createdAt.toISOString(),
    lastPlayedAt: track.lastPlayedAt ? track.lastPlayedAt.toISOString() : null,
    audioUrl: audioUrlOf(track.id),
  };
}

/** The API route that plays a track: it serves the MP3, or redirects to a signed R2 link. */
export function audioUrlOf(id: number): string {
  return `/tracks/${id}/audio`;
}
