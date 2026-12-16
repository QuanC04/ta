import { NotFoundException } from '@nestjs/common';
import type { DictationRepository } from './dictation.repository.js';
import { DictationService } from './dictation.service.js';

describe('DictationService', () => {
  let repo: { [K in keyof DictationRepository]: ReturnType<typeof vi.fn> };
  let service: DictationService;

  beforeEach(() => {
    repo = {
      lineText: vi.fn(),
      add: vi.fn(),
      currentAttempts: vi.fn().mockResolvedValue([]),
      lineCounts: vi.fn().mockResolvedValue(new Map()),
      titles: vi.fn().mockResolvedValue(new Map()),
      byDay: vi.fn().mockResolvedValue([]),
      totals: vi.fn().mockResolvedValue({ lines: 0, scoreSum: 0 }),
    };
    service = new DictationService(repo as unknown as DictationRepository);
  });

  it('saves a typed line with its text as it is now', async () => {
    repo.lineText.mockResolvedValue('Where is the station?');

    await service.record(3, { position: 2, score: 75, day: '2026-12-16' });

    expect(repo.lineText).toHaveBeenCalledWith(3, 2);
    expect(repo.add).toHaveBeenCalledWith({
      trackId: 3,
      position: 2,
      lineText: 'Where is the station?',
      score: 75,
      day: '2026-12-16',
    });
  });

  it('answers 404 for a line the transcript does not have, or a track deleted meanwhile', async () => {
    repo.lineText.mockResolvedValue(undefined);
    await expect(service.record(3, { position: 99, score: 100, day: '2026-12-16' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repo.add).not.toHaveBeenCalled();

    repo.lineText.mockResolvedValue('Hi.');
    repo.add.mockRejectedValue(new Error('insert failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));
    await expect(service.record(3, { position: 0, score: 100, day: '2026-12-16' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('sums up a track line by line: the last try decides which lines are weak', async () => {
    repo.currentAttempts.mockResolvedValue([
      { trackId: 1, position: 4, score: 50 },
      { trackId: 1, position: 0, score: 100 },
      { trackId: 1, position: 4, score: 100 }, // practised again: no longer weak
      { trackId: 1, position: 2, score: 100 },
      { trackId: 1, position: 2, score: 60 }, // got worse: weak
    ]);
    repo.lineCounts.mockResolvedValue(new Map([[1, 6]]));

    await expect(service.forTrack(1)).resolves.toEqual({
      trackId: 1,
      lines: 6,
      done: 3,
      weak: [2],
      results: [
        { position: 0, attempts: 1, lastScore: 100, bestScore: 100 },
        { position: 2, attempts: 2, lastScore: 60, bestScore: 100 },
        { position: 4, attempts: 2, lastScore: 100, bestScore: 100 },
      ],
    });
    expect(repo.currentAttempts).toHaveBeenCalledWith(1);
  });

  it('gives the library each track with dictation done', async () => {
    repo.currentAttempts.mockResolvedValue([
      { trackId: 1, position: 0, score: 100 },
      { trackId: 2, position: 0, score: 40 },
      { trackId: 1, position: 1, score: 100 },
    ]);
    repo.lineCounts.mockResolvedValue(
      new Map([
        [1, 2],
        [2, 10],
      ]),
    );

    await expect(service.progress()).resolves.toEqual([
      { trackId: 1, lines: 2, done: 2, weak: 0 },
      { trackId: 2, lines: 10, done: 1, weak: 1 },
    ]);
    expect(repo.lineCounts).toHaveBeenCalledWith([1, 2]);
  });

  it('counts lines per day over 30 days, the week and all time, and names the hardest tracks', async () => {
    repo.byDay.mockResolvedValue([
      { day: '2026-12-01', lines: 4, scoreSum: 300 },
      { day: '2026-12-16', lines: 2, scoreSum: 150 },
    ]);
    repo.totals.mockResolvedValue({ lines: 30, scoreSum: 2500 });
    repo.currentAttempts.mockResolvedValue([
      { trackId: 7, position: 0, score: 20 },
      { trackId: 8, position: 0, score: 100 },
    ]);
    repo.titles.mockResolvedValue(new Map([[7, 'Lesson 7']]));

    const stats = await service.stats('2026-12-16');

    expect(repo.byDay).toHaveBeenCalledWith('2026-11-17');
    expect(stats).toMatchObject({ todayLines: 2, weekLines: 2, totalLines: 30, averageScore: 83 });
    expect(stats.days).toHaveLength(30);
    expect(stats.days[0]).toEqual({ day: '2026-11-17', lines: 0, averageScore: null });
    expect(stats.days.at(-1)).toEqual({ day: '2026-12-16', lines: 2, averageScore: 75 });
    expect(stats.hardest).toEqual([{ trackId: 7, title: 'Lesson 7', lines: 1, done: 1, weak: 1 }]);
    expect(repo.titles).toHaveBeenCalledWith([7]);
  });

  it('has no average before the first line', async () => {
    await expect(service.stats('2026-12-16')).resolves.toMatchObject({ totalLines: 0, averageScore: null, hardest: [] });
  });
});
