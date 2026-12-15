import { formatRate } from "@/lib/format";
import { RATE_PRESETS } from "@/lib/shortcuts";
import { Badge } from "../ui/Badge";
import { Chip } from "../ui/Chip";
import { PlayerPanel } from "./PlayerPanel";

const isRate = (a: number, b: number) => Math.abs(a - b) < 0.001;

/** Speed presets. The badge is tinted when not at 1x, so a slowed-down track is never forgotten. */
export function SpeedPanel({ rate, onRate }: { rate: number; onRate: (rate: number) => void }) {
  return (
    <PlayerPanel
      title="Tốc độ"
      badge={<Badge tone={isRate(rate, 1) ? "neutral" : "accent"}>{formatRate(rate)}</Badge>}
      hint="[ ]  \"
    >
      <div className="flex flex-wrap gap-1.5">
        {RATE_PRESETS.map((r) => (
          <Chip key={r} mono active={isRate(rate, r)} onClick={() => onRate(r)}>
            {formatRate(r)}
          </Chip>
        ))}
      </div>
    </PlayerPanel>
  );
}
