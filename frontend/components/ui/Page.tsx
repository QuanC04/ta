import type { ReactNode } from "react";

export type PageWidth = "narrow" | "default" | "medium" | "wide" | "split";

const WIDTHS: Record<PageWidth, string> = {
  narrow: "max-w-2xl",
  default: "max-w-3xl",
  medium: "max-w-4xl",
  wide: "max-w-5xl",
  // One column, then two side by side on wide screens (the player and its transcript).
  split: "max-w-3xl lg:max-w-6xl",
};

/** The page frame: centred column with breathing room. */
export function Page({ width = "default", children }: { width?: PageWidth; children: ReactNode }) {
  return <main className={`mx-auto flex w-full flex-col gap-6 px-4 pt-6 pb-8 sm:px-6 sm:pt-8 sm:pb-12 ${WIDTHS[width]}`}>{children}</main>;
}
