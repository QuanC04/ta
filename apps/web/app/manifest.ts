import type { MetadataRoute } from "next";
import { APP_COLORS, APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME, ICON_SIZES } from "@/lib/pwa";

/**
 * Web app manifest (/manifest.webmanifest): lets the app be installed on a phone's home
 * screen or as a desktop app, opening in its own window without the address bar.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: APP_DESCRIPTION,
    lang: "vi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: APP_COLORS.canvas,
    theme_color: APP_COLORS.canvas,
    icons: [
      ...ICON_SIZES.filter((size) => size >= 192).map((size) => ({
        src: `/icon/${size}`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "any" as const,
      })),
      // The full-bleed icon of app/apple-icon.tsx, for Android's shaped icons.
      { src: "/apple-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
