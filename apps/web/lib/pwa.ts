/** Name, colors and icon sizes of the installable app (web app manifest, icons, theme color). */

export const APP_NAME = "TA – Luyện nghe tiếng Anh";
export const APP_SHORT_NAME = "TA";
export const APP_DESCRIPTION = "Nghe MP3, tua bằng phím tắt, lặp đoạn A-B để luyện nghe tiếng Anh.";

/**
 * Copies of tokens in app/globals.css: the manifest, the theme-color meta tag and the
 * generated icons cannot read CSS variables. Keep them in step with the stylesheet.
 */
export const APP_COLORS = {
  /** --canvas (light): page background, browser bar and splash screen. */
  canvas: "#f6efe4",
  /** --canvas (dark). */
  canvasDark: "#2a1f1a",
  /** --accent (light): the icon's background, like the play button. */
  accent: "#f2a98a",
  /** --ink (light): the icon's sound bars. */
  ink: "#3b2a20",
} as const;

/** Icons with rounded corners (app/icon.tsx): tab favicon and the manifest's "any" icons. */
export const ICON_SIZES = [32, 192, 512] as const;

/**
 * Full-bleed square icons (app/apple-icon.tsx): iOS rounds them itself, and the 512 one is
 * the manifest's "maskable" icon, which Android crops to its own shape.
 */
export const APPLE_ICON_SIZES = [180, 512] as const;
