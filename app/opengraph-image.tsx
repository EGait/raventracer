import { ImageResponse } from "next/og";

export const alt = "Ravenmark Security: Solana stolen funds tracer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const RAVEN =
  "M13 15 L27 8.5 L38 11.5 L52 18 L62 25.5 L60.5 28.5 L56 27 L41 29.5 L36.5 34 L38 38.5 L30 39.5 L32 45.5 L23 45.5 L24.5 53 L16 49.5 L12 59 L7 45 L5.5 29 Z";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 56,
          padding: 96,
          background: "#0b0d12",
          color: "#eef0f4",
        }}
      >
        <svg width="260" height="260" viewBox="0 0 64 64">
          <path fill="#eef0f4" d={RAVEN} />
          <path d="M39.5 24.5 L57.5 26.2" fill="none" stroke="#0b0d12" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="30" cy="18.5" r="3" fill="#e5484d" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 88, fontWeight: 700, letterSpacing: -2 }}>
            Ravenmark<span style={{ color: "#e5484d" }}>.</span>
          </div>
          <div style={{ fontSize: 34, color: "#8a91a0", marginTop: 12 }}>Solana stolen funds tracer</div>
          <div style={{ fontSize: 28, color: "#8a91a0", marginTop: 8 }}>Never forgets a drainer wallet.</div>
        </div>
      </div>
    ),
    size,
  );
}
