/** The daily goal on the home page: minutes of listening, and every card due today reviewed. */

export const GOAL_MINUTE_CHOICES = [10, 15, 20, 30, 45, 60] as const;
export const DEFAULT_GOAL_MINUTES = 20;

/** Kept on this device: the phone and the PC each have their own. */
const STORAGE_KEY = "ta.goalMinutes";
const listeners = new Set<() => void>();

export function goalMinutes(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    return GOAL_MINUTE_CHOICES.includes(stored as (typeof GOAL_MINUTE_CHOICES)[number]) ? stored : DEFAULT_GOAL_MINUTES;
  } catch {
    return DEFAULT_GOAL_MINUTES;
  }
}

export function setGoalMinutes(minutes: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(minutes));
  } catch {
    // not kept: the goal is back to the default next time
  }
  listeners.forEach((listener) => listener());
}

/** For useSyncExternalStore: changes here and in other tabs. */
export function subscribeGoal(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export interface GoalProgress {
  /** 0-1 of the listening minutes. */
  listening: number;
  /** 0-1 of today's cards; 1 when none were due. */
  cards: number;
  /** Both parts together, 0-1. */
  overall: number;
  done: boolean;
}

export function goalProgress(
  listenedSec: number,
  minutes: number,
  cards: { reviewed: number; left: number } | null,
): GoalProgress {
  const listening = Math.min(1, listenedSec / (minutes * 60));
  const total = cards ? cards.reviewed + cards.left : 0;
  const cardShare = cards === null ? null : total === 0 ? 1 : cards.reviewed / total;
  const overall = cardShare === null ? listening : (listening + cardShare) / 2;
  return { listening, cards: cardShare ?? 0, overall, done: overall >= 1 };
}
