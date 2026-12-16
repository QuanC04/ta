"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getReviewQueue, getStats, type Stats } from "@/lib/api";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import {
  DEFAULT_GOAL_MINUTES,
  GOAL_MINUTE_CHOICES,
  goalMinutes,
  goalProgress,
  setGoalMinutes,
  subscribeGoal,
} from "@/lib/goal";
import { Card } from "../ui/Card";
import { ProgressRing } from "../ui/ProgressRing";

/**
 * Today's goal: a ring for the whole of it, then one meter per part (minutes of listening, cards
 * due today reviewed), the streak, and links to go and do what is left.
 */
export function TodayCard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [cards, setCards] = useState<{ reviewed: number; left: number } | null>(null);
  const minutes = useSyncExternalStore(subscribeGoal, goalMinutes, () => DEFAULT_GOAL_MINUTES);

  useEffect(() => {
    let cancelled = false;
    getStats().then(
      (s) => !cancelled && setStats(s),
      () => {}, // the library shows connection errors already
    );
    getReviewQueue().then(
      (q) => !cancelled && setCards({ reviewed: q.reviewedToday ?? 0, left: q.dueCount + q.newCount }),
      () => {}, // no decks API: the goal is the listening alone
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const progress = stats ? goalProgress(stats.todaySec, minutes, cards) : null;
  const keepStreak = stats !== null && stats.currentStreak > 0 && stats.todaySec === 0;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Mục tiêu hôm nay</p>
        <label className="flex items-center gap-1 text-xs text-ink-muted">
          Nghe
          <select
            value={minutes}
            onChange={(e) => setGoalMinutes(Number(e.target.value))}
            aria-label="Số phút nghe mỗi ngày"
            className="rounded-md bg-sunken px-1 py-0.5 font-semibold text-ink"
          >
            {GOAL_MINUTE_CHOICES.map((m) => (
              <option key={m} value={m}>
                {m} phút
              </option>
            ))}
          </select>
        </label>
      </div>

      {stats && progress ? (
        <div className="flex items-center gap-4">
          <ProgressRing value={progress.overall} complete={progress.done} label="Tiến độ mục tiêu hôm nay">
            {progress.done ? (
              <span className="flex flex-col items-center leading-tight">
                <span aria-hidden className="text-2xl text-success-ink">
                  ✓
                </span>
                <span className="text-xs font-bold text-success-ink">Xong!</span>
              </span>
            ) : (
              <span className="font-heading text-2xl font-semibold tabular-nums">{Math.round(progress.overall * 100)}%</span>
            )}
          </ProgressRing>
          <ul className="flex min-w-0 flex-1 flex-col gap-2.5 text-sm">
            <GoalPart
              name="Nghe"
              share={progress.listening}
              figure={`${formatDuration(stats.todaySec)} / ${minutes} phút`}
            />
            {cards && (
              <GoalPart
                name="Ôn thẻ"
                share={progress.cards}
                figure={cards.reviewed + cards.left === 0 ? "không có thẻ đến hạn" : `${cards.reviewed}/${cards.reviewed + cards.left} thẻ`}
                action={cards.left > 0 ? { href: "/vocab/review", label: "Ôn ngay →" } : undefined}
              />
            )}
          </ul>
        </div>
      ) : (
        <p className="text-ink-muted">Đang tải…</p>
      )}

      {stats && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {stats.currentStreak > 0 ? (
            <span className="rounded-full bg-success-soft px-2.5 py-0.5 font-semibold text-success-ink">
              Chuỗi {stats.currentStreak} ngày
            </span>
          ) : (
            <span className="text-ink-muted">Chưa có chuỗi ngày học</span>
          )}
          {keepStreak && <span className="text-honey-ink">Nghe một chút để giữ chuỗi nhé.</span>}
        </p>
      )}
      <Link href="/stats" className="mt-auto self-start text-sm font-semibold text-ink-muted hover:text-ink">
        Xem thống kê →
      </Link>
    </Card>
  );
}

/** One part of the goal: its name and figure, then a thin meter (accent on a lighter accent track). */
function GoalPart({
  name,
  share,
  figure,
  action,
}: {
  name: string;
  share: number;
  figure: string;
  action?: { href: string; label: string };
}) {
  const done = share >= 1;
  return (
    <li className="flex flex-col gap-1">
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">
          {name}
          {done && <span className="ml-1 text-success-ink">✓</span>}
        </span>
        <span className="text-xs text-ink-muted tabular-nums">{figure}</span>
      </span>
      <span
        className={cx("block h-2 overflow-hidden rounded-full", done ? "bg-success-soft" : "bg-accent-soft")}
        aria-hidden
      >
        <span
          className={cx("block h-full rounded-full", done ? "bg-success" : "bg-accent")}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
      {action && (
        <Link href={action.href} className="self-start text-xs font-semibold text-accent-strong hover:underline">
          {action.label}
        </Link>
      )}
    </li>
  );
}
