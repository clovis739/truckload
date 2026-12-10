import type { Prisma } from "@prisma/client";

export type Collection = {
  slug: string;
  title: string;
  tagline: string;
  hue: number;
  where: Prisma.LotWhereInput;
  orderBy?: Prisma.LotOrderByWithRelationInput;
  /** Search-result title/description when they should differ from the on-page title and tagline. */
  seoTitle?: string;
  seoDescription?: string;
  /** Visible paragraphs under the lots ("About these lots"). Only facts that hold for every lot in the collection. */
  intro?: string[];
  /** Visible questions and answers (also sent as FAQPage structured data). */
  faq?: { q: string; a: string }[];
  /** Retailer the goods came from: adds a "not affiliated" note under the intro. */
  retailer?: string;
};

/** Questions every retailer collection answers the same way. */
const BUYING_FAQ = [
  { q: "How much does shipping cost?", a: "Shipping is a flat $100 per order on pallets, truckloads and case packs, with no extra liftgate or residential fees. Transit times are on the shipping policy page." },
  { q: "How do I buy a lot?", a: "Every lot has one fixed price, with no auctions or bidding. Add the lot to your cart and check out, or message our team on WhatsApp to order. We confirm payment before the load ships." },
];
const titleHas = (word: string): Prisma.LotWhereInput => ({ title: { contains: word, mode: "insensitive" } });

// Curated, rule-based collections. Add or edit freely — pages are generated from this list.
export const COLLECTIONS: Collection[] = [
  { slug: "bin-store-starter", title: "Bin Store Starter Kit", tagline: "High-unit-count mixed pallets that fill tables fast.", hue: 24, where: { units: { gte: 150 }, condition: { in: ["CUSTOMER_RETURN", "MIXED"] } }, orderBy: { units: "desc" } },
  { slug: "under-1000", title: "Pallets Under $1,000", tagline: "Low-risk lots for first-time buyers and small shops.", hue: 150, where: { priceCents: { lte: 100000 } }, orderBy: { priceCents: "asc" } },
  { slug: "brand-new-overstock", title: "Brand-New Overstock", tagline: "Sealed retail inventory — list it online the day it lands.", hue: 215, where: { condition: "NEW" } },
  { slug: "truckloads", title: "Truckload Deals", tagline: "Multi-pallet lots for high-volume resellers and exporters.", hue: 0, where: { lotSize: "TRUCKLOAD" }, orderBy: { palletCount: "desc" } },
  { slug: "flip-ready-electronics", title: "Flip-Ready Electronics", tagline: "New and shelf-pull tech that sells well on marketplaces.", hue: 250, where: { category: { slug: "electronics" }, condition: { in: ["NEW", "SHELF_PULL"] } } },
  { slug: "repair-and-refurb", title: "Repair & Refurb", tagline: "Salvage lots priced for technicians and parts resellers.", hue: 10, where: { condition: "SALVAGE" } },
  { slug: "holiday-ready", title: "Get Holiday-Ready", tagline: "Toys, decor and gifting stock to land before Q4 traffic.", hue: 330, where: { category: { slug: { in: ["toys-baby", "home-kitchen", "general-merchandise"] } } } },
  {
    slug: "amazon-return-pallets",
    title: "Amazon Return Pallets & Truckloads",
    tagline: "Amazon customer returns, LPN and fulfillment-center overstock loads.",
    hue: 35,
    retailer: "Amazon",
    where: { OR: [titleHas("Amazon"), { description: { contains: "Amazon", mode: "insensitive" } }] },
    seoTitle: "Amazon Return Pallets & Truckloads for Sale",
    seoDescription: "Buy Amazon return pallets and liquidation truckloads at fixed prices: customer returns, LPN loads and fulfillment-center overstock for resellers.",
    intro: [
      "These lots come out of Amazon's supply chain: customer returns, LPN (license plate number) returns and overstock pulled from Amazon fulfillment centers. Most are mixed general merchandise; others are focused loads such as shoes, clothing or health and personal care.",
      "Each listing shows the condition grade, pallet count, where the load ships from and its fixed price before you order. Returns vary in condition, so expect a mix of like-new, open-box and used items and plan time to test and sort before you resell.",
    ],
    faq: [
      { q: "What is an Amazon return pallet?", a: "A pallet or truckload of items that customers sent back to Amazon, or that Amazon pulled from its fulfillment centers as overstock. Resellers buy them in bulk for a fraction of the retail value." },
      { q: "What does LPN mean on an Amazon load?", a: "LPN stands for license plate number: the barcode label Amazon puts on individual returned items. LPN loads are returned items that still carry that label." },
      { q: "Can I see what's in a load before I buy?", a: "Each lot page lists its condition grade, pallet count, ship-from location and price, plus the manifest where one is available. For anything else, ask us on WhatsApp or through the contact page before you order." },
      ...BUYING_FAQ,
    ],
  },
  {
    slug: "target-liquidation-pallets",
    title: "Target Liquidation Pallets & Truckloads",
    tagline: "General merchandise, high-piece-count and apparel loads from Target's supply chain.",
    hue: 355,
    retailer: "Target",
    where: titleHas("Target"),
    seoTitle: "Target Liquidation Pallets & Truckloads for Sale",
    seoDescription: "Shop Target liquidation pallets and truckloads at fixed prices: general merchandise, high-piece-count, apparel and case-pack loads for resellers.",
    intro: [
      "Target loads are popular with bin stores and discount shops: high piece counts of home goods, toys, apparel, seasonal items and everyday general merchandise. Many ship directly from Target distribution centers.",
      "Each listing shows its condition grade, pallet count, where it ships from and its fixed price, so you can compare loads side by side before you order.",
    ],
    faq: [
      { q: "What is in a Target liquidation pallet?", a: "Usually a mix of general merchandise: home goods, toys, apparel, seasonal items and household essentials. Some loads are focused, such as apparel or extra-large items. The lot page shows its category and condition grade." },
      { q: "What does HPC mean on a Target load?", a: "HPC means high piece count: loads with many smaller, lower-priced items. Bin stores like them because they fill tables quickly." },
      ...BUYING_FAQ,
    ],
  },
  {
    slug: "walmart-liquidation-pallets",
    title: "Walmart Liquidation Pallets & Truckloads",
    tagline: "General merchandise, appliance and electronics loads from Walmart's supply chain.",
    hue: 210,
    retailer: "Walmart",
    where: titleHas("Walmart"),
    seoTitle: "Walmart Liquidation Pallets & Truckloads for Sale",
    seoDescription: "Buy Walmart liquidation pallets and truckloads at fixed prices: general merchandise, appliances and electronics from Walmart distribution centers.",
    intro: [
      "Walmart loads cover general merchandise, appliances, electronics and sporting goods, many shipped directly from Walmart distribution centers. Conditions range from new overstock to mixed customer returns.",
      "Each listing shows its condition grade, pallet count, where it ships from and its fixed price before you order.",
    ],
    faq: [
      { q: "What is in a Walmart liquidation truckload?", a: "Mostly general merchandise: household goods, toys, small appliances and seasonal items. Some loads focus on one department, such as appliances or electronics. The lot page shows its category and condition grade." },
      ...BUYING_FAQ,
    ],
  },
  {
    slug: "home-depot-lowes-pallets",
    title: "Home Depot & Lowe's Tool Pallets",
    tagline: "Tools, hardware and home-improvement loads from Home Depot and Lowe's.",
    hue: 25,
    retailer: "Home Depot or Lowe's",
    where: { OR: [titleHas("Home Depot"), titleHas("Lowe's"), titleHas("Lowes")] },
    seoTitle: "Home Depot & Lowe's Liquidation Pallets for Sale",
    seoDescription: "Buy Home Depot and Lowe's liquidation pallets and truckloads: power tools, hardware and home-improvement returns and overstock at fixed prices.",
    intro: [
      "Home-improvement loads from Home Depot and Lowe's: power tools, hand tools, hardware, lighting, plumbing and other home and garden goods. Most are mixed customer returns and overstock, many shipped directly from the retailers' distribution centers.",
      "Each listing shows its condition grade, pallet count, where it ships from and its fixed price before you order. Tool returns can include open-box and used items, so plan time to test them before resale.",
    ],
    faq: [
      { q: "What is in a Home Depot return pallet?", a: "Mostly tools, hardware and home-improvement goods that customers returned or that were overstocked, often including power tools, lighting and plumbing items. The lot page shows its condition grade." },
      ...BUYING_FAQ,
    ],
  },
  { slug: "staff-picks", title: "Staff Picks", tagline: "Lots our buying team would stock in their own stores.", hue: 90, where: { featured: true } },
];

export function getCollection(slug: string) {
  return COLLECTIONS.find((c) => c.slug === slug);
}
