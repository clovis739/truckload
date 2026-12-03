import { ImageResponse } from "next/og";
import { getBrandLogo } from "@/lib/brand";

// Default social card for every page that doesn't have its own (lot pages do: lots/[slug]/opengraph-image.tsx).
export const alt = "Wholesale liquidation pallets, truckloads and case packs";
// Re-rendered every 10 minutes so a new business name (Admin → Business profile) shows up on share cards.
export const revalidate = 600;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  const brand = await getBrandLogo();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#00205f", color: "#ffffff", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 32 32">
            <rect x="1" y="1" width="30" height="30" rx="8" fill="#ffffff" />
            <path d="M9 14.5 16 8.5l7 6" fill="none" stroke="#0b45c4" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M9 20.2 16 14.2l7 6" fill="none" stroke="#00205f" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="8.6" y="22.8" width="14.8" height="2.8" rx="1.4" fill="#00205f" />
          </svg>
          <div style={{ display: "flex", fontSize: 52, fontWeight: 700 }}>
            {brand.accent && brand.name.includes(brand.accent) ? (
              <>
                <span>{brand.name.slice(0, brand.name.lastIndexOf(brand.accent))}</span>
                <span style={{ color: "#8fb3ff" }}>{brand.accent}</span>
                <span>{brand.name.slice(brand.name.lastIndexOf(brand.accent) + brand.accent.length)}</span>
              </>
            ) : (
              <span>{brand.name}</span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: "#8fb3ff" }}>Truckload & pallet liquidation deals</div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, lineHeight: 1.08, maxWidth: 1000 }}>Manifested returns & overstock by the case, pallet or truckload.</div>
          <div style={{ display: "flex", fontSize: 28, color: "rgba(251,248,241,0.7)" }}>Fixed prices · Every lot manifested</div>
        </div>
        <div style={{ display: "flex", height: 12, width: 240, background: "#8fb3ff", borderRadius: 6 }} />
      </div>
    ),
    size,
  );
}
