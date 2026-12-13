/**
 * Spaced repetition in the style of SM-2 / Anki, with four answers.
 *
 * - again: forgotten. The card starts over (due again today) and gets harder (ease − 0.2).
 * - hard:  remembered with effort. Interval grows slowly (×1.2), ease − 0.15.
 * - good:  1 day, then 6 days, then interval × ease.
 * - easy:  4 days for a new card, otherwise more than good (×1.3), ease + 0.15.
 *
 * Intervals always keep the order hard < good < easy, so the buttons never contradict each other.
 */

export const RATINGS = ['again', 'hard', 'good', 'easy'] as const;
export type Rating = (typeof RATINGS)[number];

export interface CardState {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL_DAYS = 36500;

const cap = (days: number) => Math.min(MAX_INTERVAL_DAYS, days);

/** Days until the next review for each answer, without changing the card. */
export function previewIntervals(state: CardState): Record<Rating, number> {
  if (state.repetitions === 0) return { again: 0, hard: 1, good: 1, easy: 4 };
  const prev = Math.max(1, state.intervalDays);
  const hard = cap(Math.max(prev + 1, Math.round(prev * 1.2)));
  const goodRaw = state.repetitions === 1 ? 6 : Math.round(prev * state.ease);
  const good = cap(Math.max(goodRaw, hard + 1));
  const easy = cap(Math.max(Math.round(goodRaw * 1.3), good + 1));
  return { again: 0, hard, good, easy };
}

/** The card's state after one answer. Only the four scheduling fields are returned. */
export function schedule(state: CardState, rating: Rating): CardState {
  const intervalDays = previewIntervals(state)[rating];
  const { ease, repetitions, lapses } = state;
  switch (rating) {
    case 'again':
      return { ease: Math.max(MIN_EASE, ease - 0.2), intervalDays, repetitions: 0, lapses: lapses + 1 };
    case 'hard':
      return { ease: Math.max(MIN_EASE, ease - 0.15), intervalDays, repetitions: repetitions + 1, lapses };
    case 'good':
      return { ease, intervalDays, repetitions: repetitions + 1, lapses };
    case 'easy':
      return { ease: ease + 0.15, intervalDays, repetitions: repetitions + 1, lapses };
  }
}
