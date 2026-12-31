import { addDays, bestStreak, currentStreak } from './days.js';

describe('days', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts the streak ending today', () => {
    const days = new Set(['2026-12-11', '2026-12-12', '2026-12-13']);
    expect(currentStreak(days, '2026-12-13')).toBe(3);
  });

  it('keeps yesterday streak alive while today is still empty', () => {
    const days = new Set(['2026-12-11', '2026-12-12']);
    expect(currentStreak(days, '2026-12-13')).toBe(2);
  });

  it('loses the streak after a missed day', () => {
    expect(currentStreak(new Set(['2026-12-10']), '2026-12-13')).toBe(0);
  });

  it('finds the longest run', () => {
    expect(bestStreak(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07'])).toBe(3);
    expect(bestStreak([])).toBe(0);
  });
});
