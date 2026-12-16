"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getStats, type Stats } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { Card } from "../ui/Card";
import type { CardTone } from "../ui/card-styles";
import { Notice } from "../ui/Notice";
import { DailyChart } from "./DailyChart";
import { DictationStatsCard } from "./DictationStatsCard";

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
      <h1 className="text-4xl font-semibold tracking-tight">Thống kê luyện nghe</h1>
      {error && <Notice>{error}</Notice>}
      {!stats && !error && <p className="text-ink-muted">Đang tải…</p>}
      {stats && (
        <>
          {/* Today and the streak are what matters day to day: they get the colour. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Hôm nay" value={formatDuration(stats.todaySec)} tone={stats.todaySec > 0 ? "accent" : "surface"} />
            <Tile
              label="Chuỗi ngày học"
              value={`${stats.currentStreak} ngày`}
              tone={stats.currentStreak > 0 ? "success" : "surface"}
              note={
                stats.bestStreak > stats.currentStreak
                  ? `kỷ lục ${stats.bestStreak} ngày`
                  : stats.currentStreak > 0
                    ? "đang là kỷ lục"
                    : undefined
              }
            />
            <Tile label="Tổng thời gian" value={formatDuration(stats.totalSec)} />
            <Tile label="Số ngày đã học" value={`${stats.activeDays} ngày`} />
          </div>
          {stats.currentStreak > 0 && stats.todaySec === 0 && (
            <Notice tone="honey">Hôm nay chưa nghe — nghe một chút để giữ chuỗi {stats.currentStreak} ngày nhé.</Notice>
          )}
          <Card>
            <DailyChart days={stats.days} today={stats.today} />
          </Card>
          <DictationStatsCard />
          <Card className="flex flex-col gap-2">
            <h2 className="font-heading text-xl font-semibold">Nghe nhiều nhất</h2>
            {stats.topTracks.length === 0 ? (
              <p className="text-sm text-ink-muted">Chưa có dữ liệu. Thời gian được tính khi bài đang phát.</p>
            ) : (
              <ol className="divide-y divide-line text-sm">
                {stats.topTracks.map((t, i) => (
                  <li key={t.trackId} className="flex items-center gap-3 py-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        i === 0 ? "bg-accent text-on-accent" : "bg-sunken text-ink-muted"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <Link
                      href={`/listen/${t.trackId}`}
                      className="flex-1 truncate font-semibold underline-offset-2 hover:underline"
                    >
                      {t.title}
                    </Link>
                    <span className="tabular-nums text-ink-muted">{formatDuration(t.seconds)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <p className="text-xs text-ink-muted">
            Chỉ tính lúc bài đang phát và tab đang mở. Ngày được tính theo giờ trên máy bạn.
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, note, tone = "surface" }: { label: string; value: string; note?: string; tone?: CardTone }) {
  return (
    <Card tone={tone} padding="sm" className="flex flex-col gap-0.5 px-4">
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="font-heading text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="text-xs text-ink-muted">{note}</p>}
    </Card>
  );
}
