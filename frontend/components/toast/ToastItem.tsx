"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { type Toast, type ToastKind, toastDuration } from "@/lib/toast";

const TONES: Record<ToastKind, string> = {
  success: "border-success/50 bg-success-soft text-success-ink",
  error: "border-danger/40 bg-danger-soft text-danger-ink",
  info: "border-line-strong/40 bg-surface text-ink",
};

const ICONS: Record<ToastKind, { glyph: string; className: string }> = {
  success: { glyph: "✓", className: "bg-success-strong" },
  error: { glyph: "!", className: "bg-danger-strong" },
  info: { glyph: "i", className: "bg-ink-muted" },
};

/** One toast; closes itself after its duration, which pauses while it is hovered or focused. */
export function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(toastDuration(toast.kind));
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => onClose(toast.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused, toast.id, onClose]);

  const icon = ICONS[toast.kind];
  return (
    <li
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      className={cx(
        "pointer-events-auto flex w-full animate-fade-in items-start gap-3 rounded-control border py-2.5 pl-3 pr-1.5 text-sm shadow-raised",
        TONES[toast.kind],
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-surface",
          icon.className,
        )}
      >
        {icon.glyph}
      </span>
      <p className="min-w-0 flex-1 self-center break-words font-semibold">{toast.text}</p>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => onClose(toast.id)}
        className="-my-1 flex size-8 shrink-0 items-center justify-center rounded-full text-lg leading-none opacity-70 hover:opacity-100"
      >
        <span aria-hidden="true">×</span>
      </button>
    </li>
  );
}
