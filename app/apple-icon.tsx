import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Apple touch icon: the Facets stone on white. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fff",
      }}
    >
      <svg width="124" height="124" viewBox="0 0 26 26">
        <path fill="#1d5fd8" d="M13 1 3 9l10 16z" />
        <path fill="#cf2a35" d="m13 1 10 8-10 16z" />
        <path fill="#fff" d="m13 6 4 4-4 6-4-6z" />
      </svg>
    </div>,
    { ...size },
  );
}
