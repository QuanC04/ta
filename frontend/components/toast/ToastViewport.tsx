"use client";

import type { Toast } from "@/lib/toast";
import { ToastItem } from "./ToastItem";

/**
 * Bottom corner, away from the player (top of the listen page) and the sticky sync bar (top).
 * Both lists stay in the DOM even when empty, so screen readers announce what is added:
 * results politely, errors at once.
 */
export function ToastViewport({ toasts, onClose }: { toasts: Toast[]; onClose: (id: number) => void }) {
  const regular = toasts.filter((t) => t.kind !== "error");
  const errors = toasts.filter((t) => t.kind === "error");
  const listClass = "flex flex-col gap-2";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-stretch gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:left-auto sm:w-96 sm:p-4">
      <ol role="status" aria-live="polite" aria-atomic="false" aria-label="Thông báo" className={listClass}>
        {regular.map((t) => (
          <ToastItem key={t.id} toast={t} onClose={onClose} />
        ))}
      </ol>
      <ol aria-live="assertive" aria-atomic="false" aria-label="Lỗi" className={listClass}>
        {errors.map((t) => (
          <ToastItem key={t.id} toast={t} onClose={onClose} />
        ))}
      </ol>
    </div>
  );
}
