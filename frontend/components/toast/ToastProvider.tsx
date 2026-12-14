"use client";

import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { type Toast, type ToastKind, TOAST_MAX_VISIBLE } from "@/lib/toast";
import { type ToastApi, ToastContext } from "./toast-context";
import { ToastViewport } from "./ToastViewport";

/** Holds the toasts on screen; any client component below it can add one with useToast(). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const close = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback((kind: ToastKind, text: string) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, kind, text }].slice(-TOAST_MAX_VISIBLE));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (text) => show("success", text),
      error: (text) => show("error", text),
      info: (text) => show("info", text),
    }),
    [show],
  );

  return (
    <ToastContext value={api}>
      {children}
      <ToastViewport toasts={toasts} onClose={close} />
    </ToastContext>
  );
}
