import type { DictationProgress, LineResult } from './dictation.schemas.js';

export interface ScoredLine {
  trackId: number;
  position: number;
  score: number;
}

/** The last try decides: a line typed perfectly since its mistakes is no longer weak. */
export const isWeak = (line: LineResult) => line.lastScore < 100;

/** One result per line, in transcript order, from attempts oldest first. */
export function lineResults(attempts: Omit<ScoredLine, 'trackId'>[]): LineResult[] {
  const byLine = new Map<number, LineResult>();
  for (const { position, score } of attempts) {
    const line = byLine.get(position);
    if (line) {
      line.attempts++;
      line.lastScore = score;
      line.bestScore = Math.max(line.bestScore, score);
    } else {
      byLine.set(position, { position, attempts: 1, lastScore: score, bestScore: score });
    }
  }
  return [...byLine.values()].sort((a, b) => a.position - b.position);
}

/** Per track with attempts: lines typed and lines to practise again (attempts oldest first). */
export function progressByTrack(attempts: ScoredLine[], lineCounts: Map<number, number>): DictationProgress[] {
  const byTrack = new Map<number, ScoredLine[]>();
  for (const attempt of attempts) {
    const list = byTrack.get(attempt.trackId);
    if (list) list.push(attempt);
    else byTrack.set(attempt.trackId, [attempt]);
  }
  return [...byTrack].map(([trackId, list]) => {
    const results = lineResults(list);
    return {
      trackId,
      lines: lineCounts.get(trackId) ?? results.length,
      done: results.length,
      weak: results.filter(isWeak).length,
    };
  });
}
