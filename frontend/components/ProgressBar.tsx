"use client";

import { useRef, useState } from "react";
import { formatTime } from "@/lib/format";

interface ProgressBarProps {
  currentTime: number;
  duration: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  bookmarkTimes?: number[];
  onSeek: (time: number) => void;
}

/**
 * Click or drag to seek. Not an <input type="range">, so arrow keys stay with the
 * global shortcuts instead of being handled twice.
 */
export function ProgressBar({
  currentTime,
  duration,
  loopA,
  loopB,
  loopEnabled,
  bookmarkTimes = [],
  onSeek,
}: ProgressBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [dragTime, setDragTime] = useState<number | null>(null);

  const pct = (t: number) => (duration > 0 ? `${Math.min(100, (t / duration) * 100)}%` : "0%");

  const timeAt = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return 0;
    return Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1) * duration;
  };

  const shown = dragTime ?? currentTime;

  return (
    <div className="select-none">
      <div
        ref={barRef}
        role="slider"
        aria-label="Vị trí phát"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${formatTime(shown)} / ${formatTime(duration)}`}
        className="group relative h-6 cursor-pointer touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragTime(timeAt(e.clientX));
        }}
        onPointerMove={(e) => {
          setHover(timeAt(e.clientX));
          if (dragTime !== null) setDragTime(timeAt(e.clientX));
        }}
        onPointerUp={(e) => {
          if (dragTime !== null) onSeek(timeAt(e.clientX));
          setDragTime(null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          {loopA !== null && (
            <div
              className={`absolute inset-y-0 ${loopEnabled ? "bg-amber-300/80 dark:bg-amber-500/50" : "bg-zinc-300 dark:bg-zinc-700"}`}
              style={{ left: pct(loopA), width: loopB !== null ? `calc(${pct(loopB)} - ${pct(loopA)})` : "2px" }}
            />
          )}
          <div className="absolute inset-y-0 left-0 bg-indigo-600 dark:bg-indigo-400" style={{ width: pct(shown) }} />
        </div>
        {bookmarkTimes.map((t) => (
          <div
            key={t}
            className="pointer-events-none absolute top-0.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-rose-600"
            style={{ left: pct(t) }}
          />
        ))}
        <div
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600 shadow ring-2 ring-white transition-transform group-hover:scale-110 dark:bg-indigo-400 dark:ring-zinc-900"
          style={{ left: pct(shown) }}
        />
        {hover !== null && (
          <div
            className="pointer-events-none absolute -top-6 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-white dark:bg-zinc-100 dark:text-zinc-900"
            style={{ left: pct(hover) }}
          >
            {formatTime(hover)}
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between font-mono text-sm tabular-nums text-zinc-500">
        <span>{formatTime(shown)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
