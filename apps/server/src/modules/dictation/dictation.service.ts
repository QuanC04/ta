import { Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { addDays } from '../stats/days.js';
import { DictationRepository } from './dictation.repository.js';
import { isWeak, lineResults, progressByTrack } from './dictation.results.js';
import type {
  DictationProgress,
  DictationStats,
  RecordAttempt,
  TrackDictation,
} from './dictation.schemas.js';

const CHART_DAYS = 30;
const WEEK_DAYS = 7;
const HARDEST_TRACKS = 5;

const average = (scoreSum: number, lines: number) => (lines ? Math.round(scoreSum / lines) : null);

@Injectable()
export class DictationService {
  constructor(private readonly dictation: DictationRepository) {}

  /** Saves one typed line, with its text now (so an edit of the line later starts it over). */
  async record(trackId: number, attempt: RecordAttempt): Promise<void> {
    const lineText = await this.dictation.lineText(trackId, attempt.position);
    if (lineText === undefined) throw new NotFoundException('Transcript line not found');
    try {
      await this.dictation.add({ trackId, lineText, ...attempt });
    } catch (error) {
      // The track was deleted in between.
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Transcript line not found');
      throw error;
    }
  }

  async forTrack(trackId: number): Promise<TrackDictation> {
    const [attempts, counts] = await Promise.all([
      this.dictation.currentAttempts(trackId),
      this.dictation.lineCounts([trackId]),
    ]);
    const results = lineResults(attempts);
    return {
      trackId,
      lines: counts.get(trackId) ?? 0,
      done: results.length,
      weak: results.filter(isWeak).map((r) => r.position),
      results,
    };
  }

  /** Tracks with dictation done, for the library. */
  async progress(): Promise<DictationProgress[]> {
    const attempts = await this.dictation.currentAttempts();
    const counts = await this.dictation.lineCounts([...new Set(attempts.map((a) => a.trackId))]);
    return progressByTrack(attempts, counts);
  }

  /** `today` is the learner's local date, sent by the browser. */
  async stats(today: string): Promise<DictationStats> {
    const firstDay = addDays(today, 1 - CHART_DAYS);
    const [byDay, totals, progress] = await Promise.all([
      this.dictation.byDay(firstDay),
      this.dictation.totals(),
      this.progress(),
    ]);
    const lookup = new Map(byDay.map((d) => [d.day, d]));
    const days = Array.from({ length: CHART_DAYS }, (_, i) => {
      const day = addDays(firstDay, i);
      const row = lookup.get(day);
      return { day, lines: row?.lines ?? 0, averageScore: row ? average(row.scoreSum, row.lines) : null };
    });
    const hardest = progress
      .filter((p) => p.weak > 0)
      .sort((a, b) => b.weak - a.weak || a.trackId - b.trackId)
      .slice(0, HARDEST_TRACKS);
    const titles = await this.dictation.titles(hardest.map((p) => p.trackId));
    return {
      today,
      todayLines: lookup.get(today)?.lines ?? 0,
      weekLines: days.slice(-WEEK_DAYS).reduce((acc, d) => acc + d.lines, 0),
      totalLines: totals.lines,
      averageScore: average(totals.scoreSum, totals.lines),
      days,
      hardest: hardest.map((p) => ({ ...p, title: titles.get(p.trackId) ?? '' })),
    };
  }
}
