"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getStats, type Stats } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { DailyChart } from "./DailyChart";

export function StatsView() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getStats().then(
      (s) => !cancelled && setStats(s),
      (e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← Thư viện bài nghe
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Thống kê luyện nghe</h1>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      {!stats && !error && <p className="text-zinc-500">Đang tải…</p>}
      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Hôm nay" value={formatDuration(stats.todaySec)} />
            <Tile
              label="Chuỗi ngày học"
              value={`${stats.currentStreak} ngày`}
              note={stats.bestStreak > stats.currentStreak ? `kỷ lục ${stats.bestStreak} ngày` : stats.currentStreak > 0 ? "đang là kỷ lục" : undefined}
            />
            <Tile label="Tổng thời gian" value={formatDuration(stats.totalSec)} />
            <Tile label="Số ngày đã học" value={`${stats.activeDays} ngày`} />
          </div>
          {stats.currentStreak > 0 && stats.todaySec === 0 && (
            <p className="text-sm text-amber-600">Hôm nay chưa nghe — nghe một chút để giữ chuỗi {stats.currentStreak} ngày nhé.</p>
          )}
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <DailyChart days={stats.days} />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Nghe nhiều nhất</h2>
            {stats.topTracks.length === 0 ? (
              <p className="text-sm text-zinc-500">Chưa có dữ liệu. Thời gian được tính khi bài đang phát.</p>
            ) : (
              <ol className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white text-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
                {stats.topTracks.map((t, i) => (
                  <li key={t.trackId} className="flex items-center gap-3 px-4 py-2">
                    <span className="w-4 text-zinc-400">{i + 1}</span>
                    <Link href={`/listen/${t.trackId}`} className="flex-1 truncate hover:text-indigo-600 dark:hover:text-indigo-400">
                      {t.title}
                    </Link>
                    <span className="tabular-nums text-zinc-500">{formatDuration(t.seconds)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <p className="text-xs text-zinc-500">
            Chỉ tính lúc bài đang phát và tab đang mở. Ngày được tính theo giờ trên máy bạn.
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
    </div>
  );
}
