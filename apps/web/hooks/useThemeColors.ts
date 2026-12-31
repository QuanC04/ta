"use client";

import { useEffect, useState } from "react";

/**
 * Reads colour tokens (CSS custom properties on :root) for code that paints outside CSS,
 * such as a canvas. Reads again when the light/dark scheme changes.
 */
export function useThemeColors<K extends string>(tokens: Record<K, string>, fallback: Record<K, string>): Record<K, string> {
  const [colors, setColors] = useState(fallback);

  useEffect(() => {
    const read = () => {
      const style = getComputedStyle(document.documentElement);
      const next = { ...fallback };
      for (const key of Object.keys(tokens) as K[]) {
        const value = style.getPropertyValue(tokens[key]).trim();
        if (value) next[key] = value;
      }
      setColors(next);
    };
    read();
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", read);
    return () => scheme.removeEventListener("change", read);
    // The token names and fallbacks are module constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return colors;
}
