import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#070807",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          width="22"
          height="26"
          viewBox="0 0 22 26"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Bookmark */}
          <path d="M2 1h18v24l-9-5.5L2 25V1z" fill="#b6ff3b" />
          {/* Play triangle */}
          <path d="M9 8.5l7 4.5-7 4.5V8.5z" fill="#070807" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
