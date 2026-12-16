"use client";

import { useEffect, useSyncExternalStore } from "react";
import { wakeServer } from "@/lib/api";
import { isWaking, subscribeWaking } from "@/lib/server-wake";

/**
 * "Đang đánh thức máy chủ…" at the top while a call waits for a sleeping server (Render).
 * Also pings the server once on load, so it starts while the page renders.
 */
export function ServerWakeBanner() {
  const waking = useSyncExternalStore(subscribeWaking, isWaking, () => false);
  useEffect(() => void wakeServer(), []);
  // Under the tab bar, not over it; sticky so it stays in sight when the page is scrolled.
  return (
    <div role="status" aria-live="polite" className="pointer-events-none sticky top-0 z-40 flex justify-center px-3">
      {waking && (
        <p className="mt-1 mb-2 animate-fade-in flex max-w-md items-center gap-2 rounded-full border border-accent/50 bg-accent-soft px-4 py-2 text-sm text-ink shadow-soft">
          <span aria-hidden className="size-2.5 shrink-0 animate-pulse rounded-full bg-accent-strong" />
          <span>
            <b>Đang đánh thức máy chủ…</b> Máy chủ miễn phí nghỉ sau 15 phút không dùng, lần mở đầu mất khoảng 30–60 giây.
          </span>
        </p>
      )}
    </div>
  );
}
