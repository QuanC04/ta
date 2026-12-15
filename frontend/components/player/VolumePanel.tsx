import { Badge } from "../ui/Badge";
import { Chip } from "../ui/Chip";
import { PlayerPanel } from "./PlayerPanel";

interface VolumePanelProps {
  volume: number;
  muted: boolean;
  onToggleMute: () => void;
  onVolume: (volume: number) => void;
}

/** Mute button and volume slider; honey while muted. */
export function VolumePanel({ volume, muted, onToggleMute, onVolume }: VolumePanelProps) {
  return (
    <PlayerPanel
      title="Âm lượng"
      badge={<Badge tone={muted ? "honey" : "neutral"}>{muted ? "đang tắt" : `${Math.round(volume * 100)}%`}</Badge>}
      hint="M"
    >
      <div className="flex items-center gap-3">
        <Chip active={muted} tone="honey" onClick={onToggleMute}>
          {muted ? "Bật tiếng" : "Tắt tiếng"}
        </Chip>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          onChange={(e) => onVolume(Number(e.target.value))}
          onPointerUp={(e) => e.currentTarget.blur()}
          aria-label="Âm lượng"
          className="w-full"
        />
      </div>
    </PlayerPanel>
  );
}
