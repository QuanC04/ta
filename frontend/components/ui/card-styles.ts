import { cx } from "@/lib/cx";

/** surface: plain paper card; the others are tinted to draw the eye (see globals.css). */
export type CardTone = "surface" | "accent" | "success" | "honey" | "sunken";
export type CardPadding = "none" | "sm" | "md" | "lg";

const TONES: Record<CardTone, string> = {
  surface: "bg-surface border-line/70 shadow-soft",
  accent: "bg-accent-soft border-accent/50 shadow-soft",
  success: "bg-success-soft border-success/50 shadow-soft",
  honey: "bg-honey-soft border-honey/60 shadow-soft",
  sunken: "bg-sunken border-transparent shadow-well",
};

const PADDINGS: Record<CardPadding, string> = {
  none: "",
  sm: "p-3",
  md: "p-4 sm:p-5",
  lg: "p-6 sm:p-7",
};

export interface CardStyle {
  tone?: CardTone;
  padding?: CardPadding;
  /** Lifts on hover and sinks when pressed: for cards that are links or buttons. */
  interactive?: boolean;
  className?: string;
}

export function cardClass({ tone = "surface", padding = "md", interactive = false, className }: CardStyle = {}) {
  return cx("rounded-card border", TONES[tone], PADDINGS[padding], interactive && "lift", className);
}
