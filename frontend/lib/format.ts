/** 75.4 -> "1:15", 3725 -> "1:02:05" */
export function formatTime(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const s = Math.floor(totalSeconds);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** 75.43 -> "1:15.4", for A-B markers where tenths matter. */
export function formatPreciseTime(totalSeconds: number): string {
  const tenths = Math.floor((totalSeconds % 1) * 10);
  return `${formatTime(totalSeconds)}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRate(rate: number): string {
  return `${Number(rate.toFixed(2))}x`;
}

/** Study time in words: "45 giây", "12 phút", "1 giờ 5 phút". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} giây`;
  const minutes = Math.round(s / 60);
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/** "T7 12/12" for a "YYYY-MM-DD" day. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  return `${weekday === 0 ? "CN" : `T${weekday + 1}`} ${d}/${m}`;
}
