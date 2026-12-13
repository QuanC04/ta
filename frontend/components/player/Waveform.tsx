"use client";

import { useEffect, useRef, useState } from "react";
import { useThemeColors } from "@/hooks/useThemeColors";
import { formatTime } from "@/lib/format";
import type { WaveformZoom } from "@/lib/shortcuts";

interface WaveformProps {
  peaks: Uint8Array;
  pointsPerSec: number;
  duration: number;
  currentTime: number;
  zoom: WaveformZoom;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  bookmarkTimes: number[];
  onSeek: (time: number) => void;
}

const HEIGHT = 88;
const BAR = 2;
const GAP = 1;
/** Colour tokens from globals.css (--wave-*), with the light values as fallback. */
const COLOR_TOKENS = {
  played: "--wave-played",
  unplayed: "--wave-unplayed",
  loop: "--wave-loop",
  loopIdle: "--wave-loop-idle",
  loopEdge: "--wave-loop-edge",
  bookmark: "--wave-bookmark",
  playhead: "--wave-playhead",
};
const FALLBACK_COLORS = {
  played: "#d9825c",
  unplayed: "#c9b8a4",
  loop: "rgba(233, 184, 92, 0.28)",
  loopIdle: "rgba(147, 122, 100, 0.16)",
  loopEdge: "#c99232",
  bookmark: "#b4466a",
  playhead: "#a34922",
};

/** Visible time range: the whole track, or a window that follows the playhead. */
function viewOf(zoom: WaveformZoom, duration: number, currentTime: number): [number, number] {
  if (zoom === "full" || duration <= zoom) return [0, Math.max(duration, 0.001)];
  const start = Math.min(Math.max(currentTime - zoom * 0.3, 0), duration - zoom);
  return [start, start + zoom];
}

/**
 * The track's loudness over time: pauses between sentences show as gaps, so you
 * can click right where a sentence starts. Zoomed views scroll with playback.
 */
export function Waveform(props: WaveformProps) {
  const { peaks, pointsPerSec, duration, currentTime, zoom, loopA, loopB, loopEnabled, bookmarkTimes, onSeek } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [dragTime, setDragTime] = useState<number | null>(null);
  /** Playback time when the drag started: the view stays put while dragging. */
  const [dragAnchor, setDragAnchor] = useState<number | null>(null);
  const COLORS = useThemeColors(COLOR_TOKENS, FALLBACK_COLORS);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const shownTime = dragTime ?? currentTime;
  const [start, end] = viewOf(zoom, duration, dragAnchor ?? currentTime);
  const span = end - start;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = HEIGHT * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, HEIGHT);

    const x = (t: number) => ((t - start) / span) * width;

    if (loopA !== null) {
      const right = loopB ?? loopA;
      ctx.fillStyle = loopEnabled ? COLORS.loop : COLORS.loopIdle;
      ctx.fillRect(x(loopA), 0, Math.max(2, x(right) - x(loopA)), HEIGHT);
      ctx.fillStyle = COLORS.loopEdge;
      ctx.fillRect(x(loopA) - 0.5, 0, 1, HEIGHT);
      if (loopB !== null) ctx.fillRect(x(loopB) - 0.5, 0, 1, HEIGHT);
    }

    // One bar per few pixels; each bar shows the loudest point in its time slice.
    const bars = Math.floor(width / (BAR + GAP));
    const mid = HEIGHT / 2;
    for (let i = 0; i < bars; i++) {
      const t0 = start + (i / bars) * span;
      const t1 = start + ((i + 1) / bars) * span;
      const p0 = Math.floor(t0 * pointsPerSec);
      const p1 = Math.max(p0 + 1, Math.ceil(t1 * pointsPerSec));
      let peak = 0;
      for (let p = p0; p < p1 && p < peaks.length; p++) if (peaks[p] > peak) peak = peaks[p];
      const h = Math.max(1, (peak / 255) * (HEIGHT - 8));
      ctx.fillStyle = t0 < shownTime ? COLORS.played : COLORS.unplayed;
      ctx.fillRect(i * (BAR + GAP), mid - h / 2, BAR, h);
    }

    ctx.fillStyle = COLORS.bookmark;
    for (const t of bookmarkTimes) {
      if (t < start || t > end) continue;
      ctx.fillRect(x(t) - 1, 0, 2, HEIGHT);
      ctx.beginPath();
      ctx.moveTo(x(t) - 4, 0);
      ctx.lineTo(x(t) + 4, 0);
      ctx.lineTo(x(t), 6);
      ctx.fill();
    }

    ctx.fillStyle = COLORS.playhead;
    ctx.fillRect(x(shownTime) - 1, 0, 2, HEIGHT);
  }, [peaks, pointsPerSec, width, start, end, span, shownTime, loopA, loopB, loopEnabled, bookmarkTimes, COLORS]);

  const timeAt = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const t = start + ((clientX - rect.left) / rect.width) * span;
    return Math.min(Math.max(t, 0), duration);
  };

  return (
    <div ref={wrapRef} className="select-none">
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: HEIGHT }}
        className="block cursor-pointer touch-none rounded-control bg-sunken shadow-well"
        role="img"
        aria-label="Dạng sóng âm, bấm để tua"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragAnchor(currentTime);
          setDragTime(timeAt(e.clientX));
        }}
        onPointerMove={(e) => dragTime !== null && setDragTime(timeAt(e.clientX))}
        onPointerUp={(e) => {
          if (dragTime !== null) onSeek(timeAt(e.clientX));
          setDragTime(null);
          setDragAnchor(null);
        }}
      />
      {zoom !== "full" && (
        <div className="mt-0.5 flex justify-between font-mono text-xs tabular-nums text-ink-muted">
          <span>{formatTime(start)}</span>
          <span>{formatTime(end)}</span>
        </div>
      )}
    </div>
  );
}
