import type { Track } from '../../database/schema.js';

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

/** `audioUrl`: the API route that plays it, signed when the backend is locked (AudioLinks). */
export function toTrackResponse(track: Track, audioUrl: string): TrackResponse {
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
    audioUrl,
  };
}
