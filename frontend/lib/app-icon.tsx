import { ImageResponse } from "next/og";
import { APP_COLORS } from "./pwa";

/** Heights of the five sound-wave bars, as a share of the icon size. */
const BARS = [0.2, 0.38, 0.54, 0.38, 0.2];
const BAR_WIDTH = 0.075;
const BAR_GAP = 0.045;

/**
 * The app icon: brown sound-wave bars on the peach of the play button. The bars stay inside
 * the middle 80% circle, so Android can crop the square one ("maskable") to any shape.
 * "rounded" has transparent rounded corners; "square" fills the whole image.
 */
export function appIcon(size: number, shape: "rounded" | "square"): ImageResponse {
  // A tab favicon is tiny: bigger bars keep it readable.
  const scale = size <= 48 ? 1.35 : 1;
  const width = Math.max(2, Math.round(size * BAR_WIDTH * scale));
  const gap = Math.max(1, Math.round(size * BAR_GAP * scale));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: APP_COLORS.accent,
          borderRadius: shape === "rounded" ? Math.round(size * 0.22) : 0,
        }}
      >
        {BARS.map((height, i) => (
          <div
            key={i}
            style={{
              width,
              height: Math.round(size * height * scale),
              marginLeft: i === 0 ? 0 : gap,
              borderRadius: width,
              background: APP_COLORS.ink,
            }}
          />
        ))}
      </div>
    ),
    { width: size, height: size },
  );
}
