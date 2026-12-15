import { appIcon } from "@/lib/app-icon";
import { APPLE_ICON_SIZES } from "@/lib/pwa";

/** Served at /apple-icon/<size>, made once at build time. */
export function generateImageMetadata() {
  return APPLE_ICON_SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function AppleIcon({ id }: { id: Promise<string | number> }) {
  return appIcon(Number(await id), "square");
}
