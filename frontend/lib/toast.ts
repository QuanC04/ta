/** Toast notifications: kinds and timings. Change them here, not in components. */
export type ToastKind = "success" | "error" | "info";

export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

/** How long a toast stays before closing itself (paused while hovered or focused). */
export const TOAST_DURATION_MS = 3500;
/** Errors stay a little longer: they are often longer and need reading. */
export const TOAST_ERROR_DURATION_MS = 6000;
/** Oldest toasts are dropped beyond this many on screen. */
export const TOAST_MAX_VISIBLE = 4;

export const toastDuration = (kind: ToastKind) => (kind === "error" ? TOAST_ERROR_DURATION_MS : TOAST_DURATION_MS);
