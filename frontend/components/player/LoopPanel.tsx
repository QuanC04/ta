import type { LoopState } from "@/hooks/useAudioPlayer";
import { formatPreciseTime } from "@/lib/format";
import { REPEAT_OPTIONS } from "@/lib/shortcuts";
import { Badge } from "../ui/Badge";
import { Chip } from "../ui/Chip";
import { PlayerPanel } from "./PlayerPanel";

interface LoopPanelProps {
  loop: LoopState;
  onMarkA: () => void;
  onMarkB: () => void;
  onToggleLoop: () => void;
  onClear: () => void;
  onRepeat: (times: number) => void;
  className?: string;
}

/** A-B loop: the two marks, loop on/off, clear, and how many times. Honey while it is looping. */
export function LoopPanel({ loop, onMarkA, onMarkB, onToggleLoop, onClear, onRepeat, className }: LoopPanelProps) {
  const hasLoop = loop.a !== null && loop.b !== null;
  return (
    <PlayerPanel
      title="Lặp đoạn A-B"
      badge={
        loop.enabled && (
          <Badge tone="honey">
            Đang lặp · lần {loop.played}
            {loop.repeat !== Infinity && `/${loop.repeat}`}
          </Badge>
        )
      }
      hint="A  B  L  C"
      tone={loop.enabled ? "honey" : "surface"}
      className={className}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip mono onClick={onMarkA}>
          A {loop.a !== null ? formatPreciseTime(loop.a) : "—"}
        </Chip>
        <Chip mono onClick={onMarkB}>
          B {loop.b !== null ? formatPreciseTime(loop.b) : "—"}
        </Chip>
        <Chip mono active={loop.enabled} tone="honey" disabled={!hasLoop} onClick={onToggleLoop}>
          {loop.enabled ? "Đang lặp" : "Lặp"}
        </Chip>
        <Chip mono disabled={loop.a === null} onClick={onClear}>
          Xóa
        </Chip>
        <span className="mx-1 h-5 w-px bg-line" />
        <span className="text-sm text-ink-muted">Số lần:</span>
        {REPEAT_OPTIONS.map((n) => (
          <Chip key={n} mono active={loop.repeat === n} onClick={() => onRepeat(n)}>
            {n === Infinity ? "∞" : n}
          </Chip>
        ))}
      </div>
    </PlayerPanel>
  );
}
