"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getStats, type Stats } from "@/lib/api";
import { formatDuration } from "@/lib/format";

/** One line on the home page: today's time and the streak, linking to the stats page. */
export function StatsBadge() {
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

  return (
    <Link
      href="/stats"
      className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm hover:border-indigo-400 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span>Thống kê</span>
      {stats && (
        <span className="text-zinc-500">
          · hôm nay {formatDuration(stats.todaySec)}
          {stats.currentStreak > 0 && ` · chuỗi ${stats.currentStreak} ngày`}
        </span>
      )}
    </Link>
  );
}
