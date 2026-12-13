import type { ReactNode } from "react";

/** A keyboard key cap. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-line bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink shadow-key">
      {children}
    </kbd>
  );
}
