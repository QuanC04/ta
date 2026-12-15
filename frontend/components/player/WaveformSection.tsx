import type { LoopState } from "@/hooks/useAudioPlayer";
import type { WaveformState } from "@/hooks/useWaveform";
import { WAVEFORM_ZOOMS, type WaveformZoom, waveformZoomLabel } from "@/lib/shortcuts";
import { Chip } from "../ui/Chip";
import { Waveform } from "./Waveform";

interface WaveformSectionProps {
  waveform: WaveformState;
  zoom: WaveformZoom;
  onZoom: (zoom: WaveformZoom) => void;
  duration: number;
  currentTime: number;
  loop: LoopState;
  bookmarkTimes: number[];
  onSeek: (sec: number) => void;
}

/** The waveform with its zoom chips, or a line saying why it is not there yet. */
export function WaveformSection({
  waveform,
  zoom,
  onZoom,
  duration,
  currentTime,
  loop,
  bookmarkTimes,
  onSeek,
}: WaveformSectionProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">
          {waveform.status === "computing" && "Đang tạo dạng sóng (chỉ lần đầu)…"}
          {waveform.status === "loading" && "Đang tải dạng sóng…"}
          {waveform.status === "unavailable" && waveform.reason}
        </span>
        {waveform.status === "ready" && (
          <div className="flex items-center gap-1" title="Phím Z">
            {WAVEFORM_ZOOMS.map((z) => (
              <Chip key={z} mono active={zoom === z} onClick={() => onZoom(z)}>
                {waveformZoomLabel(z)}
              </Chip>
            ))}
          </div>
        )}
      </div>
      {waveform.status === "ready" && duration > 0 && (
        <Waveform
          peaks={waveform.peaks}
          pointsPerSec={waveform.pointsPerSec}
          duration={duration}
          currentTime={currentTime}
          zoom={zoom}
          loopA={loop.a}
          loopB={loop.b}
          loopEnabled={loop.enabled}
          bookmarkTimes={bookmarkTimes}
          onSeek={onSeek}
        />
      )}
    </div>
  );
}
