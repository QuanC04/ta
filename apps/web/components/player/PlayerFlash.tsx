import type { PlayerFlash as Flash } from "@/hooks/usePlayerFlash";

/** The message of `usePlayerFlash`, centred at the top of the player. */
export function PlayerFlash({ flash }: { flash: Flash | null }) {
  if (!flash) return null;
  return (
    <div
      key={flash.id}
      className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 animate-seek-flash rounded-full bg-accent px-4 py-1.5 font-mono text-lg font-semibold text-on-accent shadow-raised"
    >
      {flash.text}
    </div>
  );
}
