import { type CardState, MIN_EASE, previewIntervals, RATINGS, schedule, START_EASE } from './sm2.js';

const fresh: CardState = { ease: START_EASE, intervalDays: 0, repetitions: 0, lapses: 0 };

describe('sm2', () => {
  it('schedules a new card: again today, hard/good tomorrow, easy in 4 days', () => {
    expect(previewIntervals(fresh)).toEqual({ again: 0, hard: 1, good: 1, easy: 4 });
  });

  it('goes 1 day, 6 days, then interval × ease when always good', () => {
    const one = schedule(fresh, 'good');
    const two = schedule(one, 'good');
    const three = schedule(two, 'good');

    expect([one.intervalDays, two.intervalDays, three.intervalDays]).toEqual([1, 6, 15]);
    expect(three).toMatchObject({ ease: START_EASE, repetitions: 3, lapses: 0 });
  });

  it('starts over and lowers ease when forgotten', () => {
    const learnt = { ease: 2.5, intervalDays: 15, repetitions: 3, lapses: 0 };

    expect(schedule(learnt, 'again')).toEqual({ ease: 2.3, intervalDays: 0, repetitions: 0, lapses: 1 });
  });

  it('never lets ease fall under the minimum', () => {
    let state: CardState = { ...fresh, ease: MIN_EASE + 0.05 };
    state = schedule(state, 'hard');
    state = schedule(state, 'again');

    expect(state.ease).toBe(MIN_EASE);
  });

  it('keeps hard < good < easy for every state', () => {
    for (const ease of [1.3, 2.5, 3.2]) {
      for (const repetitions of [1, 2, 5]) {
        for (const intervalDays of [1, 3, 10, 200]) {
          const p = previewIntervals({ ease, intervalDays, repetitions, lapses: 0 });
          expect(p.hard).toBeLessThan(p.good);
          expect(p.good).toBeLessThan(p.easy);
        }
      }
    }
  });

  it('applies each answer as previewed', () => {
    const state = { ease: 2.2, intervalDays: 8, repetitions: 4, lapses: 1 };
    const preview = previewIntervals(state);

    for (const rating of RATINGS) expect(schedule(state, rating).intervalDays).toBe(preview[rating]);
    expect(schedule(state, 'easy').ease).toBeCloseTo(2.35);
    expect(schedule(state, 'hard').ease).toBeCloseTo(2.05);
  });

  it('caps the interval at 100 years', () => {
    expect(previewIntervals({ ease: 3, intervalDays: 30000, repetitions: 9, lapses: 0 }).easy).toBe(36500);
  });
});
