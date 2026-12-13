"use client";

import { useState } from "react";
import { formatDay, formatDuration } from "@/lib/format";

interface DailyChartProps {
  days: { day: string; seconds: number }[];
}

const HEIGHT_PX = 160;

/** Listening time per day: one bar per day, hover (or focus) a day for its value. */
export function DailyChart({ days }: DailyChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.seconds), 60);
  const shown = hover !== null ? days[hover] : null;
  const labelAt = new Set([0, Math.floor(days.length / 2), days.length - 1]);

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-medium">Thời gian nghe {days.length} ngày gần đây</span>
        <span className="tabular-nums text-zinc-500" aria-live="polite">
          {shown ? `${formatDay(shown.day)}: ${shown.seconds ? formatDuration(shown.seconds) : "không nghe"}` : `cao nhất ${formatDuration(max)}`}
        </span>
      </figcaption>
      <div className="relative" style={{ height: HEIGHT_PX }}>
        {/* recessive reference line at the top value */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-zinc-200 dark:border-zinc-800" />
        <div className="absolute inset-x-0 bottom-0 border-t border-zinc-300 dark:border-zinc-700" />
        <div className="absolute inset-0 flex items-end gap-0.5" onMouseLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <button
              key={d.day}
              type="button"
              aria-label={`${formatDay(d.day)}: ${d.seconds ? formatDuration(d.seconds) : "không nghe"}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="flex h-full flex-1 items-end rounded-sm outline-offset-2 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50"
            >
              <span
                className={`w-full rounded-t ${hover === i ? "bg-indigo-700 dark:bg-indigo-300" : "bg-indigo-600 dark:bg-indigo-400"}`}
                style={{ height: d.seconds ? `max(3px, ${(d.seconds / max) * 100}%)` : 0 }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="relative h-4 text-xs text-zinc-500">
        {days.map((d, i) =>
          labelAt.has(i) ? (
            <span
              key={d.day}
              className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full"
              style={{ left: `${((i + 0.5) / days.length) * 100}%` }}
            >
              {formatDay(d.day)}
            </span>
          ) : null,
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-500">Xem dạng bảng</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-1 font-normal">Ngày</th>
              <th className="py-1 font-normal">Thời gian nghe</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-zinc-100 dark:border-zinc-800">
                <td className="py-1">{formatDay(d.day)}</td>
                <td className="py-1">{d.seconds ? formatDuration(d.seconds) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
