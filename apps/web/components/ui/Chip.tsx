import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Colour of a chip that is on: accent for a choice, honey for "looping", success for "done". */
export type ChipTone = "accent" | "honey" | "success";

const ACTIVE: Record<ChipTone, string> = {
  accent: "border-accent bg-accent text-on-accent shadow-soft",
  honey: "border-honey bg-honey text-on-honey shadow-soft",
  success: "border-success bg-success text-on-success shadow-soft",
};

interface ChipProps {
  active?: boolean;
  tone?: ChipTone;
  disabled?: boolean;
  /** Monospace digits for times and speeds. */
  mono?: boolean;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}

/** A small rounded toggle or choice button. */
export function Chip({ active = false, tone = "accent", disabled = false, mono = false, title, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active}
      className={cx(
        // Taller on touch screens (about 38px) so a finger hits the right chip.
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm select-none pointer-coarse:py-2",
        "disabled:cursor-not-allowed disabled:opacity-40",
        mono && "font-mono tabular-nums",
        active ? ACTIVE[tone] : "border-line bg-surface text-ink hover:bg-sunken active:pressed",
      )}
    >
      {children}
    </button>
  );
}
