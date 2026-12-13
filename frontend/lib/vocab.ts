import type { Card, Rating } from "./api";

export const RATING_LABELS: Record<Rating, string> = {
  again: "Quên",
  hard: "Khó",
  good: "Được",
  easy: "Dễ",
};

export const RATING_ORDER: Rating[] = ["again", "hard", "good", "easy"];

/**
 * Next intervals of a card just answered "again" (it starts over as a new card).
 * Mirrors previewIntervals() in backend/src/vocab/sm2.ts for repetitions = 0.
 */
export const RELEARN_PREVIEW: Record<Rating, number> = { again: 0, hard: 1, good: 1, easy: 4 };

/** 0 -> "hôm nay", 1 -> "1 ngày", 21 -> "3 tuần", 75 -> "2,5 tháng", 400 -> "1,1 năm". */
export function formatInterval(days: number): string {
  if (days <= 0) return "hôm nay";
  if (days < 14) return `${days} ngày`;
  if (days < 60) return `${Math.round(days / 7)} tuần`;
  const one = (n: number) => String(Number(n.toFixed(1))).replace(".", ",");
  if (days < 365) return `${one(days / 30)} tháng`;
  return `${one(days / 365)} năm`;
}

/** Where a card stands, for lists: "Mới", "Cần ôn", "Ôn lại sau 6 ngày". */
export function cardStatus(card: Pick<Card, "dueDay">, today: string): { label: string; due: boolean } {
  if (card.dueDay === null) return { label: "Mới", due: true };
  if (card.dueDay <= today) return { label: "Cần ôn", due: true };
  const days = Math.round((Date.parse(card.dueDay) - Date.parse(today)) / 86_400_000);
  return { label: `Ôn lại sau ${formatInterval(days)}`, due: false };
}

/** "3 cần ôn · 5 mới", leaving out the zero parts. */
export function waitingLabel(due: number, fresh: number): string {
  return [due > 0 && `${due} cần ôn`, fresh > 0 && `${fresh} mới`].filter(Boolean).join(" · ");
}

/** Biggest CSV the server accepts (about 1 MB of text); bigger files are refused before upload. */
export const MAX_CSV_BYTES = 1_000_000;
