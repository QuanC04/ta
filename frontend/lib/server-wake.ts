/**
 * Render's free plan stops the backend after about 15 idle minutes; the next call then waits
 * 30-60 s while it starts again, or fails.
 */

/** Show a connection notice only if the initial health check is still pending. */
export const WAKE_NOTICE_AFTER_MS = 2500;
/** Reads are tried again for this long before the app says the server cannot be reached. */
export const WAKE_TIMEOUT_MS = 90_000;
/** What Render answers while the server starts. */
export const WAKING_STATUSES = new Set([502, 503, 504]);

/** Wait before the next try: 2 s, 4 s, 6 s, then every 8 s. */
export const retryDelay = (attempt: number) => Math.min(2000 * (attempt + 1), 8000);

/** A backend on this machine never sleeps: no waiting, no retries, errors at once. */
export function isSleepyBackend(apiUrl: string): boolean {
  return !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(apiUrl);
}
