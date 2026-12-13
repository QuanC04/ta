"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getStats, type Stats } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { cardClass } from "../ui/card-styles";

/** Today's listening time and the streak; links to the stats page. */
export function TodayCard() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let cancelled = false;
    getStats().then(
      (s) => !cancelled && setStats(s),
      () => {}, // the library shows connection errors already
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const keepStreak = stats !== null && stats.currentStreak > 0 && stats.todaySec === 0;

  return (
    <Link href="/stats" className={cardClass({ interactive: true, className: "flex flex-col gap-2" })}>
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Hôm nay</p>
      {stats ? (
        <>
          <p className="font-heading text-3xl font-semibold">{formatDuration(stats.todaySec)}</p>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {stats.currentStreak > 0 ? (
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 font-semibold text-success-ink">
                Chuỗi {stats.currentStreak} ngày
              </span>
            ) : (
              <span className="text-ink-muted">Chưa có chuỗi ngày học</span>
            )}
          </p>
          {keepStreak && (
            <p className="rounded-control bg-honey-soft px-3 py-1.5 text-sm text-honey-ink">
              Nghe một chút để giữ chuỗi nhé.
            </p>
          )}
        </>
      ) : (
        <p className="text-ink-muted">Đang tải…</p>
      )}
      <span className="mt-auto text-sm font-semibold text-ink-muted">Xem thống kê →</span>
    </Link>
  );
}
