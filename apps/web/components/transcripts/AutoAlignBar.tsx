import type { WhisperJobStatus } from "@/hooks/useWhisperJob";
import { formatDuration } from "@/lib/format";
import { Button } from "../ui/Button";
import { WhisperProgress } from "./WhisperProgress";

interface AutoAlignBarProps {
  status: WhisperJobStatus;
  message: string;
  /** false: Whisper is not installed on the backend's PC; null: not known. */
  installed: boolean | null;
  elapsedSec: number;
  /** Usual time for this track, or null while its length is unknown. */
  estimateSec: number | null;
  onStart: (force: boolean) => void;
  onCancel: () => void;
}

/** "Tự khớp bằng Whisper": the button, the wait, and what came out. */
export function AutoAlignBar({ status, message, installed, elapsedSec, estimateSec, onStart, onCancel }: AutoAlignBarProps) {
  const running = status === "running";
  const hint =
    installed === false
      ? "Whisper chưa được cài: chạy apps\\server\\scripts\\install-whisper.ps1, hoặc đặt WORKERS_AI_TOKEN trong apps/server/.env để dùng Cloudflare Workers AI, rồi khởi động lại backend."
      : `Máy tự nghe bài và đặt mốc cho từng câu${estimateSec ? ` (lần đầu mất khoảng ${formatDuration(estimateSec)})` : ""}, rồi bạn nghe lại các câu có dấu ⚠.`;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm">
      {running ? (
        <WhisperProgress elapsedSec={elapsedSec} estimateSec={estimateSec} onCancel={onCancel} />
      ) : (
        <>
          <Button size="sm" disabled={installed === false} onClick={() => onStart(false)}>
            Tự khớp bằng Whisper
          </Button>
          <span
            aria-live="polite"
            className={status === "error" ? "text-danger-strong" : message ? "text-ink" : "text-ink-muted"}
          >
            {message || hint}
          </span>
          {status === "done" && (
            <button
              type="button"
              onClick={() => onStart(true)}
              className="text-xs text-ink-muted underline underline-offset-2 hover:text-ink"
              title="Bỏ kết quả nghe đã lưu, cho Whisper nghe lại cả bài"
            >
              Cho Whisper nghe lại
            </button>
          )}
        </>
      )}
    </div>
  );
}
