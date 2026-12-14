"use client";

import { useContext } from "react";
import { type ToastApi, ToastContext } from "@/components/toast/toast-context";

/** Shows a short message after an action: `toast.success("Đã lưu")`, `toast.error(message)`. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider> (app/layout.tsx).");
  return api;
}
