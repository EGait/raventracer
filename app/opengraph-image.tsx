import { ImageResponse } from "next/og";
import { MARK_DARK_SVG } from "@/lib/brand";

export const alt = "Ravenmark Security: Solana stolen funds tracer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const src = `data:image/svg+xml;base64,${Buffer.from(MARK_DARK_SVG).toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: 96,
          background: "#0E0F13",
          color: "#F4F3EF",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={276} height={288} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 92, fontWeight: 800, letterSpacing: -2 }}>
            Ravenmark<span style={{ color: "#E5484D", marginLeft: -6 }}>.</span>
          </div>
          <div style={{ fontSize: 24, color: "#8A9099", letterSpacing: 10, marginTop: 4 }}>SECURITY</div>
          <div style={{ fontSize: 34, color: "#8A9099", marginTop: 36 }}>Solana stolen funds tracer.</div>
          <div style={{ fontSize: 34, color: "#8A9099" }}>Never forgets a drainer wallet.</div>
        </div>
      </div>
    ),
    size,
  );
}
