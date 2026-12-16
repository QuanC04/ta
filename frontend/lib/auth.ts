/**
 * The backend's lock (APP_PASSWORD on Render): the token POST /auth/login gave for the password,
 * kept on this device and sent with every API call. A backend without a password never asks.
 */

const TOKEN_KEY = "ta.authToken";

export function authToken(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null; // storage blocked (private mode): the app asks again on the next visit
  }
}

export function saveAuthToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Not kept: the app works until the page is closed.
  }
}

function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // nothing kept anyway
  }
}

const listeners = new Set<() => void>();

/** The backend answered 401: forget the token and open the password screen. */
export function signInNeeded(): void {
  clearAuthToken();
  listeners.forEach((listener) => listener());
}

/** Calls `listener` each time an API call needs the password; returns the unsubscribe. */
export function onSignInNeeded(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
