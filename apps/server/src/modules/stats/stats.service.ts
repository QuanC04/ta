import { Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { addDays, bestStreak, currentStreak } from './days.js';
import { StatsRepository } from './stats.repository.js';
import type { RecordListening, StatsResponse } from './stats.schemas.js';

const CHART_DAYS = 30;
const TOP_TRACKS = 5;

@Injectable()
export class StatsService {
  constructor(private readonly stats: StatsRepository) {}

  async record(body: RecordListening): Promise<void> {
    try {
      await this.stats.add(body.day, body.trackId, body.seconds);
    } catch (error) {
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
  }

  /** `today` is the learner's local date, sent by the browser. */
  async summary(today: string): Promise<StatsResponse> {
    const [totals, topTracks] = await Promise.all([this.stats.totalsByDay(), this.stats.topTracks(TOP_TRACKS)]);
    const byDay = new Map(totals.map((t) => [t.day, t.seconds]));
    const active = totals.filter((t) => t.seconds > 0).map((t) => t.day);
    const days = Array.from({ length: CHART_DAYS }, (_, i) => {
      const day = addDays(today, i - CHART_DAYS + 1);
      return { day, seconds: byDay.get(day) ?? 0 };
    });
    return {
      today,
      todaySec: byDay.get(today) ?? 0,
      totalSec: totals.reduce((acc, t) => acc + t.seconds, 0),
      activeDays: active.length,
      currentStreak: currentStreak(new Set(active), today),
      bestStreak: bestStreak(active),
      days,
      topTracks,
    };
  }
}
