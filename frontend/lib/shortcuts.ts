/** Seek steps and playback limits. Change them here; the help panel reads the same values. */
export const SEEK_SMALL_SEC = 2;
export const CTRL_REWIND_SEC = 3;
export const SEEK_LARGE_SEC = 5;
export const RATE_STEP = 0.1;
export const RATE_MIN = 0.5;
export const RATE_MAX = 2;
export const REPEAT_OPTIONS = [1, 3, 5, Infinity] as const;
/** Speeds with a button of their own in the player's "Tốc độ" panel. */
export const RATE_PRESETS = [0.5, 0.75, 0.9, 1, 1.25, 1.5] as const;
/** How long the player shows what a key did ("⟲ 2s", "1x", "🔖 0:12.3"). */
export const PLAYER_FLASH_MS = 700;

/** Waveform view: whole track, or a window of N seconds that follows playback. */
export type WaveformZoom = "full" | number;
export const WAVEFORM_ZOOMS: WaveformZoom[] = ["full", 30, 10];
export const DEFAULT_WAVEFORM_ZOOM: WaveformZoom = 30;

/** "Toàn bài", "30s": the zoom chips and the flash of the Z key. */
export const waveformZoomLabel = (zoom: WaveformZoom) => (zoom === "full" ? "Toàn bài" : `${zoom}s`);

/** Syncing a transcript: Enter is pressed a little after a line starts, so the mark is moved back. */
export const SYNC_REACTION_SEC = 0.25;
/** Step of the fine adjustment of a line's start (buttons and the , / . keys). */
export const SYNC_NUDGE_SEC = 0.1;

/** Shown in the help panel; keep in sync with docs/PROJECT.md. */
export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Ctrl (nhấn rồi thả)", action: `Lùi ${CTRL_REWIND_SEC} giây, kể cả khi gõ chữ. Trong Nghe chép, nghe lại đoạn nếu đã dừng` },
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
  { keys: "N", action: "Đánh dấu (bookmark) vị trí hiện tại và ghi chú — Enter để xong" },
  { keys: ", / .", action: "Nhảy tới bookmark trước / sau" },
  { keys: "Z", action: "Đổi mức phóng dạng sóng (toàn bài / 30 giây / 10 giây)" },
  { keys: "P", action: "Nghe lại câu đang phát hoặc vừa hết; trong Nghe chép, nghe lại đoạn đang chép" },
  { keys: "T", action: "Bật / Tắt tự dừng sau mỗi câu lời thoại" },
  { keys: "V", action: "Lưu từ mới (lấy chữ đang bôi đen và câu đang phát)" },
  { keys: "?", action: "Hiện / Ẩn bảng phím tắt" },
];

/** Keys of the transcript sync screen; keep in sync with docs/PROJECT.md. */
export const SYNC_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Enter", action: `Câu đang chọn bắt đầu từ đây (lùi sẵn ${SYNC_REACTION_SEC}s cho kịp tay) rồi sang câu sau` },
  { keys: "Backspace", action: "Bỏ mốc vừa đặt, quay lại câu trước" },
  { keys: "Space", action: "Phát / Dừng" },
  { keys: "Ctrl (nhấn rồi thả)", action: `Lùi ${CTRL_REWIND_SEC} giây` },
  { keys: "← / →", action: `Lùi / Tiến ${SEEK_SMALL_SEC} giây` },
  { keys: "↑ / ↓", action: "Chọn câu trước / sau" },
  { keys: ", / .", action: `Dời mốc câu đang chọn sớm / muộn ${SYNC_NUDGE_SEC}s` },
  { keys: "P", action: "Nghe lại câu đang chọn" },
  { keys: "[ / ]", action: `Giảm / Tăng tốc độ ${RATE_STEP}x` },
];

/** Dictation: after a line is typed without a mistake, the next one starts after this pause. */
export const DICTATION_AUTO_NEXT_MS = 900;

/** Keys of the dictation box; keep in sync with docs/PROJECT.md. */
export const DICTATION_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Enter", action: "Kiểm tra: hiện từ đúng và dấu sao cho từ sai hoặc thiếu. Đúng hết thì Enter để đi tiếp" },
  { keys: "Shift + Enter", action: "Nghe lại từ đầu đoạn đang chép" },
  { keys: "Tab", action: "Gợi ý 1 từ tiếp theo (Shift + Tab để rời ô gõ)" },
  { keys: "Ctrl (nhấn rồi thả)", action: `Đang phát: lùi ${CTRL_REWIND_SEC} giây trong đoạn. Đã dừng: nghe lại từ đầu đoạn` },
];

/** Keys of the flashcard review screen; keep in sync with docs/PROJECT.md. */
export const REVIEW_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Space / Enter", action: "Lật thẻ (xem nghĩa)" },
  { keys: "1 / 2 / 3 / 4", action: "Quên / Khó / Được / Dễ (sau khi lật)" },
  { keys: "S", action: "Nghe phát âm từ" },
  { keys: "E", action: "Nghe câu ví dụ (đọc máy)" },
  { keys: "C", action: "Nghe câu gốc trong bài nghe" },
  { keys: "Enter (khi gõ)", action: "Ôn kiểu Nghe & gõ: kiểm tra từ vừa gõ" },
  { keys: "Shift+Enter (khi gõ)", action: "Ôn kiểu Nghe & gõ: nghe lại" },
];

/** A word saved while listening keeps this much sound around the moment when no line is synced. */
export const CLIP_BEFORE_SEC = 4;
export const CLIP_AFTER_SEC = 1;
