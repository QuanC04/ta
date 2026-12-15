import type { AlignResult, TranscriptLine } from "./api";

/** A synced line with fewer of its words heard the same as this gets a ⚠ to check by ear. */
export const ALIGN_LOW_CONFIDENCE = 0.5;

/**
 * Seconds of work per second of audio when the backend does not say (one built before it
 * reported it): whisper.cpp base.en, 4 threads, laptop CPU (4:30 track: 39 s; 4:18 track: 35-42 s).
 */
export const ALIGN_SECONDS_PER_AUDIO_SECOND = 0.16;

/**
 * How long Whisper usually takes for a track at the backend's speed (`GET /alignment`), or null
 * while the track's length or that speed is unknown.
 */
export function estimatedAlignSeconds(
  durationSec: number | null | undefined,
  secondsPerAudioSecond: number | null,
): number | null {
  if (!durationSec || !Number.isFinite(durationSec) || secondsPerAudioSecond === null) return null;
  return Math.max(5, Math.round(durationSec * secondsPerAudioSecond));
}

/** The lines with Whisper's times, and the indexes of the lines to check by ear. */
export function applyAlignment(
  lines: readonly TranscriptLine[],
  result: AlignResult,
): { lines: TranscriptLine[]; doubtful: number[] } {
  const next = lines.map((line, i) => ({
    ...line,
    startSec: result.lines[i]?.startSec ?? null,
    endSec: result.lines[i]?.endSec ?? null,
  }));
  const doubtful = next.flatMap((line, i) =>
    line.text.trim() && (line.startSec === null || (result.lines[i]?.confidence ?? 0) < ALIGN_LOW_CONFIDENCE) ? [i] : [],
  );
  return { lines: next, doubtful };
}

/** True when the texts still match the lines: the transcript was not edited while Whisper listened. */
export function sameTexts(lines: readonly TranscriptLine[], texts: readonly string[]): boolean {
  return lines.length === texts.length && lines.every((line, i) => line.text === texts[i]);
}
