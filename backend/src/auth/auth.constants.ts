/** A signed-in device stays signed in this long. */
export const TOKEN_TTL = '180d';
/**
 * Password tries allowed per window. Behind Render's proxy every caller shares one address,
 * so this is a limit for everyone together, which is what a one-person app wants.
 */
export const LOGIN_ATTEMPTS = 10;
export const LOGIN_WINDOW_MS = 10 * 60 * 1000;
