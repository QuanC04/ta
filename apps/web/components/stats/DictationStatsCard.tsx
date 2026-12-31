"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type DictationStats, getDictationStats } from "@/lib/api";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";

/** Dictation in numbers: lines typed today, this week and in all, their accuracy, and what to practise again. */
export function DictationStatsCard() {
  const [stats, setStats] = useState<DictationStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getDictationStats().then(
      (s) => !cancelled && setStats(s),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return null; // the listening stats above still stand
  if (!stats) return null;

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">Nghe chép</h2>
      {stats.totalLines === 0 ? (
        <p className="text-sm text-ink-muted">
          Chưa chép câu nào. Mở một bài có lời thoại, chọn <b>Nghe chép</b>: mỗi câu gõ xong được lưu ở đây.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Figure label="Hôm nay" value={`${stats.todayLines} câu`} />
            <Figure label="7 ngày qua" value={`${stats.weekLines} câu`} />
            <Figure label="Tổng" value={`${stats.totalLines} câu`} />
            <Figure
              label="Tự gõ đúng"
              value={stats.averageScore === null ? "—" : `${stats.averageScore}%`}
              note="số từ không cần gợi ý"
            />
          </dl>
          {stats.hardest.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-ink-muted">Bài còn câu hay sai</h3>
              <ul className="divide-y divide-line text-sm">
                {stats.hardest.map((t) => (
                  <li key={t.trackId} className="flex items-center gap-3 py-2">
                    <Link
                      href={`/listen/${t.trackId}`}
                      className="flex-1 truncate font-semibold underline-offset-2 hover:underline"
                    >
                      {t.title}
                    </Link>
                    <span className="tabular-nums text-ink-muted">
                      chép {t.done}/{t.lines}
                    </span>
                    <Badge tone="honey">{t.weak} câu sai</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-muted">Mở bài, chọn Nghe chép rồi bấm “Luyện lại câu hay sai”.</p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-control bg-sunken px-3 py-2">
      <dt className="text-xs font-bold tracking-wide text-ink-muted uppercase">{label}</dt>
      <dd className="font-heading text-xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-ink-muted">{note}</dd>}
    </div>
  );
}
