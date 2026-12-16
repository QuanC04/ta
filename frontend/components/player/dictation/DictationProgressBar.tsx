import { Button } from "../../ui/Button";

interface DictationProgressBarProps {
  /** Lines typed at least once; null while the saved results load. */
  done: number | null;
  lines: number;
  /** Lines whose last try was not perfect. */
  weak: number;
  /** The current line's last saved score, if it was typed before. */
  lastScore: number | null;
  practising: boolean;
  onPractice: () => void;
  onStop: () => void;
}

/** "Đã chép 12/20 câu · lần trước 80%", and the button that goes through the weak lines again. */
export function DictationProgressBar({
  done,
  lines,
  weak,
  lastScore,
  practising,
  onPractice,
  onStop,
}: DictationProgressBarProps) {
  if (done === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control bg-sunken px-3 py-2 text-sm text-ink-muted">
      <span>
        {practising ? (
          <b className="text-ink">Đang luyện lại câu hay sai</b>
        ) : (
          <>
            Đã chép <b className="tabular-nums text-ink">{done}/{lines}</b> câu
          </>
        )}
        {lastScore !== null && (
          <span className={lastScore < 100 ? "text-danger-ink" : "text-success-ink"}> · câu này lần trước {lastScore}%</span>
        )}
      </span>
      {practising ? (
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onStop}>
          Về cả bài
        </Button>
      ) : (
        weak > 0 && (
          <Button size="sm" className="ml-auto" onClick={onPractice}>
            Luyện lại {weak} câu hay sai
          </Button>
        )
      )}
    </div>
  );
}
