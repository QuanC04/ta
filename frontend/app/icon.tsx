import { appIcon } from "@/lib/app-icon";
import { ICON_SIZES } from "@/lib/pwa";

/** Served at /icon/<size>, made once at build time. */
export function generateImageMetadata() {
  return ICON_SIZES.map((size) => ({ id: String(size), size: { width: size, height: size }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  return appIcon(Number(await id), "rounded");
}
