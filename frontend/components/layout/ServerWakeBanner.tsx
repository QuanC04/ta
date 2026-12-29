"use client";

import { useEffect, useState } from "react";
import { wakeServer } from "@/lib/api";

export function ServerWakeBanner() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => wakeServer(setWaiting), []);
  return (
    <div role="status" aria-live="polite" className="flex justify-center px-3">
      {waiting && (
        <p className="mt-1 mb-2 animate-fade-in flex max-w-md items-center gap-2 rounded-control border border-accent/50 bg-accent-soft px-4 py-2 text-sm text-ink shadow-soft">
          <span aria-hidden className="size-2.5 shrink-0 animate-pulse rounded-full bg-accent-strong" />
          <span>
            <b>Đang kết nối với máy chủ…</b> Nếu máy chủ đang ngủ, lần kết nối này có thể mất 30–60 giây.
          </span>
        </p>
      )}
    </div>
  );
}
