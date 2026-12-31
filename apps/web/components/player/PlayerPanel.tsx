import { Card } from "../ui/Card";

interface PlayerPanelProps {
  title: string;
  /** Next to the title: the current value ("1.25x", "80%", "Đang lặp"). */
  badge?: React.ReactNode;
  /** The keys of the panel, at the right of the title. */
  hint?: string;
  tone?: "surface" | "honey";
  className?: string;
  children: React.ReactNode;
}

/** A small card under the player for one setting: speed, volume, A-B loop. */
export function PlayerPanel({ title, badge, hint, tone = "surface", className = "", children }: PlayerPanelProps) {
  return (
    <Card tone={tone} className={className}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          {title} {badge}
        </h3>
        {hint && <span className="font-mono text-xs text-ink-muted">{hint}</span>}
      </div>
      {children}
    </Card>
  );
}
