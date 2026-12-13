import { NotFoundException } from '@nestjs/common';
import type { StatsRepository } from './stats.repository.js';
import { StatsService } from './stats.service.js';

describe('StatsService', () => {
  let repo: { [K in keyof StatsRepository]: ReturnType<typeof vi.fn> };
  let service: StatsService;

  beforeEach(() => {
    repo = { add: vi.fn(), totalsByDay: vi.fn(), topTracks: vi.fn() };
    service = new StatsService(repo as unknown as StatsRepository);
  });

  it('summarises totals, streaks and a zero-filled 30-day chart', async () => {
    repo.totalsByDay.mockResolvedValue([
      { day: '2026-11-01', seconds: 100 },
      { day: '2026-12-12', seconds: 600 },
      { day: '2026-12-13', seconds: 300 },
    ]);
    repo.topTracks.mockResolvedValue([{ trackId: 1, title: 'Listening 1', seconds: 1000 }]);

    const stats = await service.summary('2026-12-13');

    expect(stats).toMatchObject({ todaySec: 300, totalSec: 1000, activeDays: 3, currentStreak: 2, bestStreak: 2 });
    expect(stats.days).toHaveLength(30);
    expect(stats.days[0]).toEqual({ day: '2026-11-14', seconds: 0 });
    expect(stats.days.at(-1)).toEqual({ day: '2026-12-13', seconds: 300 });
  });

  it('answers 404 when recording time for a missing track', async () => {
    repo.add.mockRejectedValue(new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));

    await expect(service.record({ trackId: 9, day: '2026-12-13', seconds: 5 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
