import type { Article } from "./types";
import entries from "./remex-posts.json";

/**
 * Short reading notes on sourcing, reselling and inventory topics (entries in remex-posts.json).
 * The file names are historical; nothing here is shown with a third-party name, and the old
 * /blog/remex-* URLs redirect to the current slugs (see next.config.ts).
 */
export const REMEX_POSTS: Article[] = entries.map((entry, index) => ({
  slug: entry.slug,
  title: entry.title,
  excerpt: entry.summary,
  date: entry.date,
  category: entry.category,
  author: "team",
  readMins: 1,
  featured: index === 0,
  tags: [entry.category],
  body: [
    { h: "In short", p: [entry.summary] },
    { h: "Put it into practice", p: [
      "Every lot we list shows its condition, contents and price up front, so you can apply these checks before you order. [Browse our lots](/lots), or [contact our team](/contact) with questions about a specific load.",
    ] },
  ],
}));

/** Use the site's existing local photography for each reading-note category. */
export const REMEX_COVERS = Object.fromEntries(entries.map((entry) => [entry.slug,
  entry.category === "K-Beauty Wholesale" || entry.category === "Small Lots & Low MOQ" ? "cosmetics"
    : entry.category === "Live Selling" ? "beauty"
    : entry.category === "Inventory Management" ? "shelvingBoxes"
    : entry.category === "Company News" ? "warehouseBig" : "woodenPallets",
]));
