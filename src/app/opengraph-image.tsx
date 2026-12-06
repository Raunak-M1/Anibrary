import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#070807",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "0px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "32px",
          }}
        >
          <svg
            width="80"
            height="96"
            viewBox="0 0 22 26"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M2 1h18v24l-9-5.5L2 25V1z" fill="#b6ff3b" />
            <path d="M9 8.5l7 4.5-7 4.5V8.5z" fill="#070807" />
          </svg>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <span
              style={{
                color: "#b6ff3b",
                fontSize: "80px",
                fontWeight: 900,
                letterSpacing: "0.12em",
                fontFamily: "sans-serif",
                lineHeight: 1,
              }}
            >
              ANIBRARY
            </span>
            <span
              style={{
                color: "#9aa39a",
                fontSize: "28px",
                fontFamily: "sans-serif",
                letterSpacing: "0.04em",
              }}
            >
              Your Anime. Your Library.
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
