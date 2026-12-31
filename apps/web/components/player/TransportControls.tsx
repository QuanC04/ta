import { CTRL_REWIND_SEC, SEEK_LARGE_SEC, SEEK_SMALL_SEC } from "@/lib/shortcuts";

interface TransportControlsProps {
  playing: boolean;
  dictating: boolean;
  onTogglePlay: () => void;
  onBack: (sec: number) => void;
  onForward: (sec: number) => void;
}

/** The play button is the one strong accent of the page. */
export function TransportControls({ playing, dictating, onTogglePlay, onBack, onForward }: TransportControlsProps) {
  const playLabel = playing ? "Dừng (Space)" : "Phát (Space)";
  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2">
      <SeekButton label={`Lùi ${SEEK_LARGE_SEC} giây (←)`} onClick={() => onBack(SEEK_LARGE_SEC)}>
        −{SEEK_LARGE_SEC}s
      </SeekButton>
      <SeekButton label={`Lùi ${CTRL_REWIND_SEC} giây${dictating ? "" : " (Ctrl)"}`} onClick={() => onBack(CTRL_REWIND_SEC)}>
        −{CTRL_REWIND_SEC}s
      </SeekButton>
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={playLabel}
        title={playLabel}
        className={`lift mx-1 flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-raised ${
          playing ? "ring-4 ring-accent/35" : ""
        }`}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
            <rect x="6" y="5" width="4" height="14" rx="1.5" />
            <rect x="14" y="5" width="4" height="14" rx="1.5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden>
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
          </svg>
        )}
      </button>
      <SeekButton label={`Tiến ${SEEK_SMALL_SEC} giây (Shift + →)`} onClick={() => onForward(SEEK_SMALL_SEC)}>
        +{SEEK_SMALL_SEC}s
      </SeekButton>
      <SeekButton label={`Tiến ${SEEK_LARGE_SEC} giây (→)`} onClick={() => onForward(SEEK_LARGE_SEC)}>
        +{SEEK_LARGE_SEC}s
      </SeekButton>
    </div>
  );
}

function SeekButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="lift h-11 min-w-12 rounded-full border border-line bg-surface px-2.5 font-mono sm:min-w-14 sm:px-3 text-sm font-semibold tabular-nums text-ink shadow-soft"
    >
      {children}
    </button>
  );
}
