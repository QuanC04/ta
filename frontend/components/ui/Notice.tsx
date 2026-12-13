import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export type NoticeTone = "danger" | "honey" | "success" | "accent";

const TONES: Record<NoticeTone, string> = {
  danger: "border-danger/40 bg-danger-soft text-danger-ink",
  honey: "border-honey/60 bg-honey-soft text-honey-ink",
  success: "border-success/50 bg-success-soft text-success-ink",
  accent: "border-accent/50 bg-accent-soft text-ink",
};

/** A tinted message box: errors, warnings, results. */
export function Notice({ tone = "danger", className, children }: { tone?: NoticeTone; className?: string; children: ReactNode }) {
  return <div className={cx("rounded-control border px-4 py-3 text-sm", TONES[tone], className)}>{children}</div>;
}
