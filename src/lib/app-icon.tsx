import { ImageResponse } from "next/og";

/**
 * Shelf's app icon, drawn in code: three disc spines on a dark tile.
 * The art stays inside the middle 80% so it survives a maskable crop.
 */
export function appIcon(size: number) {
  const spine = (height: number, color: string) => (
    <div style={{ width: size * 0.12, height: size * height, background: color, borderRadius: size * 0.02 }} />
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: size * 0.04,
          paddingBottom: size * 0.25,
          background: "#0c0a09",
        }}
      >
        {spine(0.5, "#ef4444")}
        {spine(0.42, "#e7e5e4")}
        {spine(0.46, "#a8a29e")}
      </div>
    ),
    { width: size, height: size },
  );
}
