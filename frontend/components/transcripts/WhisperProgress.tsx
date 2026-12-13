import { formatDuration, formatTime } from "@/lib/format";
import { Button } from "../ui/Button";

interface WhisperProgressProps {
  elapsedSec: number;
  /** Usual time for this track, or null while its length is unknown. */
  estimateSec: number | null;
  onCancel: () => void;
}

/** "Whisper đang nghe bài… 0:12 / thường khoảng 43 giây [Hủy]", inside a flex row. */
export function WhisperProgress({ elapsedSec, estimateSec, onCancel }: WhisperProgressProps) {
  return (
    <>
      <span aria-live="polite">
        Whisper đang nghe bài… <span className="font-mono tabular-nums">{formatTime(elapsedSec)}</span>
        {estimateSec !== null && <span className="text-ink-muted"> / thường khoảng {formatDuration(estimateSec)}</span>}
      </span>
      <Button size="xs" variant="ghost" onClick={onCancel}>
        Hủy
      </Button>
    </>
  );
}
