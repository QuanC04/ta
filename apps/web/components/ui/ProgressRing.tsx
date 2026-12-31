import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

interface ProgressRingProps {
  /** 0-1. */
  value: number;
  size?: number;
  /** What the ring measures, read by screen readers with its percentage. */
  label: string;
  /** Drawn in the success colour (the goal is met), else the accent. */
  complete?: boolean;
  children?: ReactNode;
  className?: string;
}

const STROKE = 8;

/**
 * A meter bent into a ring: the fill in the accent (or success once complete), the unfilled
 * track a lighter step of the same hue, the figure in the middle in the text colour.
 */
export function ProgressRing({ value, size = 112, label, complete = false, children, className }: ProgressRingProps) {
  const share = Math.min(1, Math.max(0, value));
  const radius = (size - STROKE) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      className={cx("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={STROKE}
          className={complete ? "stroke-success-soft" : "stroke-accent-soft"}
        />
        {share > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${share * length} ${length}`}
            className={cx("transition-[stroke-dasharray] duration-500", complete ? "stroke-success" : "stroke-accent")}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
