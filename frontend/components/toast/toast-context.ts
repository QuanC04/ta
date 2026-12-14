"use client";

import { createContext } from "react";

export interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
  info: (text: string) => void;
}

/** null outside <ToastProvider>; read it through hooks/useToast.ts. */
export const ToastContext = createContext<ToastApi | null>(null);
