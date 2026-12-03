import { ImageResponse } from "next/og";

// Stable 512×512 PNG of the brand mark (same drawing as src/components/Logo.tsx BrandMark) — used as the Organization logo in JSON-LD and in the web app manifest.
export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff" }}>
        <svg width="400" height="400" viewBox="0 0 32 32">
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#00205f" />
          <path d="M9 14.5 16 8.5l7 6" fill="none" stroke="#8fb3ff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 20.2 16 14.2l7 6" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="8.6" y="22.8" width="14.8" height="2.8" rx="1.4" fill="#ffffff" />
        </svg>
      </div>
    ),
    { width: 512, height: 512 },
  );
}
