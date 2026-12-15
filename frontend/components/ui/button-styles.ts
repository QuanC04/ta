import { cx } from "@/lib/cx";

/**
 * primary: the one main action of a view (peach). secondary: raised paper button.
 * ghost: quiet text button. danger: quiet until hovered. success: confirm / done.
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "lift bg-accent text-on-accent shadow-soft",
  secondary: "lift border border-line bg-surface text-ink shadow-soft",
  ghost: "text-ink-muted hover:bg-sunken hover:text-ink",
  danger: "text-ink-muted hover:bg-danger-soft hover:text-danger-ink",
  success: "lift bg-success text-on-success shadow-soft",
};

/** Small sizes grow on touch screens, where a finger needs about 40px. */
const SIZES: Record<ButtonSize, string> = {
  xs: "min-h-7 px-2 text-xs pointer-coarse:min-h-9",
  sm: "min-h-8 px-3 text-sm pointer-coarse:min-h-10",
  md: "min-h-10 px-4 text-sm",
  lg: "min-h-12 px-6 text-base",
};

export interface ButtonStyle {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Fully rounded instead of the 16px control radius. */
  pill?: boolean;
  className?: string;
}

export function buttonClass({ variant = "secondary", size = "md", pill = false, className }: ButtonStyle = {}) {
  return cx(
    "inline-flex items-center justify-center gap-1.5 font-semibold select-none",
    "disabled:cursor-not-allowed disabled:opacity-50",
    pill ? "rounded-full" : "rounded-control",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}
