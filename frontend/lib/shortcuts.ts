/** Seek steps and playback limits. Change them here; the help panel reads the same values. */
export const SEEK_SMALL_SEC = 2;
export const SEEK_LARGE_SEC = 5;
export const RATE_STEP = 0.1;
export const RATE_MIN = 0.5;
export const RATE_MAX = 2;
export const REPEAT_OPTIONS = [1, 3, 5, Infinity] as const;

/** Shown in the help panel; keep in sync with docs/PROJECT.md. */
export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Ctrl (nhấn rồi thả)", action: `Lùi ${SEEK_SMALL_SEC} giây — dùng được cả khi đang gõ chữ` },
  { keys: "Space", action: "Phát / Dừng" },
  { keys: "← / →", action: `Lùi / Tiến ${SEEK_LARGE_SEC} giây` },
  { keys: "Shift + ← / →", action: `Lùi / Tiến ${SEEK_SMALL_SEC} giây` },
  { keys: "[ / ]", action: `Giảm / Tăng tốc độ ${RATE_STEP}x` },
  { keys: "\\", action: "Về tốc độ 1x" },
  { keys: "M", action: "Tắt / Bật tiếng" },
  { keys: "0 – 9", action: "Nhảy tới 0% – 90% bài" },
  { keys: "A / B", action: "Đặt điểm đầu / cuối đoạn lặp" },
  { keys: "L", action: "Bật / Tắt lặp A-B" },
  { keys: "C", action: "Xóa đoạn A-B" },
  { keys: "?", action: "Hiện / Ẩn bảng phím tắt" },
];
