import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, desc, eq, sql, sum } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { listeningDays, tracks } from '../../database/schema.js';

@Injectable()
export class StatsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Adds seconds to the (day, track) row in one statement, so concurrent saves add up. */
  async add(day: string, trackId: number, seconds: number): Promise<void> {
    await this.db
      .insert(listeningDays)
      .values({ day, trackId, seconds })
      .onDuplicateKeyUpdate({ set: { seconds: sql`${listeningDays.seconds} + ${seconds}` } });
  }

  async totalsByDay(): Promise<{ day: string; seconds: number }[]> {
    const rows = await this.db
      .select({ day: listeningDays.day, seconds: sum(listeningDays.seconds) })
      .from(listeningDays)
      .groupBy(listeningDays.day)
      .orderBy(asc(listeningDays.day));
    return rows.map((r) => ({ day: r.day, seconds: Number(r.seconds ?? 0) }));
  }

  async topTracks(limit: number): Promise<{ trackId: number; title: string; seconds: number }[]> {
    const total = sum(listeningDays.seconds);
    const rows = await this.db
      .select({ trackId: tracks.id, title: tracks.title, seconds: total })
      .from(listeningDays)
      .innerJoin(tracks, eq(tracks.id, listeningDays.trackId))
      .groupBy(tracks.id, tracks.title)
      .orderBy(desc(total))
      .limit(limit);
    return rows.map((r) => ({ ...r, seconds: Number(r.seconds ?? 0) }));
  }
}
