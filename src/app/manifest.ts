import type { MetadataRoute } from "next";
import { getBrand } from "@/lib/brand";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const SITE_NAME = await getBrand();
  return {
    name: `${SITE_NAME} — Truckload & pallet liquidation deals`,
    short_name: SITE_NAME,
    description: "Truckload and pallet liquidation deals: manifested returns and overstock shipped across the US.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0d253d",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
