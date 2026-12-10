import { db } from "@/lib/db";
import { getStore } from "@/lib/store";
import { CONDITIONS, LOT_SIZES, money } from "@/lib/format";
import { COLLECTIONS } from "@/lib/collections";
import { getHelpArticles, getLegalPages, getPublishedGuides, getPublishedPages, getPublishedPosts } from "@/lib/content";
import { absoluteUrl } from "@/lib/seo";
import { getSetting } from "@/lib/settings";
import { formatAddress } from "@/components/ContactDetails";
import { COUNTRY_REGIONS } from "@/lib/countries";
import { FLAT_SHIPPING_CENTS } from "@/lib/shipping-policy";

// llms.txt (https://llmstxt.org): a plain-language map of the site, generated from live data.
// Every fact here is already published elsewhere on the site; nothing is written only for machines.
export const revalidate = 3600;

export async function GET() {
  const listed = <T extends { meta: { noindex?: boolean } }>(list: T[]) => list.filter((a) => !a.meta.noindex);
  const [posts, guides, help, legal, pages] = await Promise.all([
    getPublishedPosts().then(listed),
    getPublishedGuides().then(listed),
    getHelpArticles().then(listed),
    getLegalPages().then(listed),
    getPublishedPages().then(listed),
  ]);
  const [store, categories, sizes] = await Promise.all([
    getStore(),
    db.category.findMany({ where: { hidden: false }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { name: true, slug: true, blurb: true, _count: { select: { lots: { where: { status: "ACTIVE" } } } } } }),
    db.lot.groupBy({ by: ["lotSize"], where: { status: "ACTIVE" }, _count: true }),
  ]);
  const link = (title: string, path: string, note?: string) => `- [${title}](${absoluteUrl(path)})${note ? `: ${note}` : ""}`;
  const [business, checkout] = await Promise.all([getSetting("business"), getSetting("checkout")]);
  const payments = (checkout.paymentMethods ?? []).filter((m) => m.enabled).map((m) => m.name);
  const listJoin = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
  const regions = listJoin(COUNTRY_REGIONS.map((r) => r.region));
  const shipping = money(FLAT_SHIPPING_CENTS);
  const retailerCollections = COLLECTIONS.filter((c) => c.retailer);
  const count = (k: string) => sizes.find((s) => s.lotSize === k)?._count ?? 0;

  const lines = [
    `# ${store.name}`,
    "",
    `> ${store.bio}`,
    "",
    `${store.name} is a wholesale liquidation supplier selling truckloads and pallets of retailer customer returns, shelf pulls and overstock at fixed prices. ${store.name} is a single seller: every lot is owned and sold by us. Loads come from major US retail supply chains, including Amazon, Target, Walmart, Home Depot and Lowe's, and ship from the United States to buyers in the US and in ${COUNTRY_REGIONS.reduce((n, r) => n + r.countries.length, 0) - 1} other countries across ${regions}. Buyers are businesses that resell goods: bin stores, discount and dollar stores, online and marketplace sellers (Amazon, eBay, Whatnot, TikTok Shop), flea-market vendors, refurbishers and exporters. The website is available in English and Spanish.`,
    "",
    `${store.name} is an independent reseller and is not affiliated with or endorsed by any of the retailers named here; retailer names describe where the goods came from.`,
    "",
    "## Quick facts",
    "",
    "- Business type: wholesale liquidation supplier (B2B), single seller",
    "- Sells: liquidation truckloads, pallets and case packs of general merchandise, clothing, shoes, electronics, appliances, tools, toys, home goods, health and beauty",
    "- Pricing: one fixed price per lot (no auctions or bidding)",
    `- Shipping: ${shipping} flat per order`,
    ...(payments.length ? [`- Payment: ${listJoin(payments)}`] : []),
    `- Ships to: the United States and ${regions}`,
    "- Languages: English and Spanish",
    "",
    "## What we sell",
    "",
    ...Object.entries(LOT_SIZES).map(([k, s]) => `- ${s.plural}: ${s.note} (${count(k)} listed now)`),
    "",
    "Condition grades:",
    ...Object.values(CONDITIONS).map((c) => `- ${c.label}: ${c.note}`),
    "",
    "Categories:",
    ...categories.map((c) => link(c.name, `/c/${c.slug}`, `${c.blurb} (${c._count.lots} active lots)`)),
    "",
    "## How buying works",
    "",
    "- Every lot has one fixed price (no auctions or bidding). Add lots to the cart and check out; freight is added at checkout.",
    "- Every lot page shows its manifest (SKUs, quantities and retail values), condition grade, units, percent of retail and price per unit.",
    `- Payment: ${payments.length ? listJoin(payments) : "see checkout"}. Follow the payment instructions sent after ordering. We confirm payment before shipping. You can also contact our team to order on WhatsApp.`,
    `- Shipping: ${shipping} per order for pallets, truckloads and case packs. No additional liftgate or residential delivery fees. Every order ships to the buyer; there is no pickup. Transit estimates vary by destination; international buyers should confirm freight and import details with our team before ordering.`,
    "- Returns: requests within 15 days of pickup or delivery (60 days for orders placed November 1 through December 31 each year), approved in writing before anything is sent back; buyer pays return freight unless the error is ours. See the Return & Refund Policy (/legal/returns-and-disputes).",
    "",
    "## Contact",
    "",
    link("Contact form", "/contact", "questions about a lot, an order or bulk buying"),
    // Business facts: Admin → Site → Business profile (`business` settings, STORE_* env as fallback).
    ...(business.email ? [`- Email: ${business.email}`] : []),
    ...(business.salesEmail ? [`- Sales email: ${business.salesEmail}`] : []),
    ...(business.phone ? [`- Phone: ${business.phone}`] : []),
    ...(business.whatsapp ? [`- WhatsApp: ${business.whatsapp}`] : []),
    ...(business.addressStreet ? [`- Address: ${formatAddress(business)}`] : []),
    ...(business.hours ? [`- Hours: ${business.hours}`] : []),
    ...business.socialLinks.map((l) => `- ${l.label}: ${l.href}`),
    "",
    "## Key pages",
    "",
    link("Home", "/"),
    link("All lots", "/lots"),
    link("Pallets", "/pallets"),
    link("Truckloads", "/truckloads"),
    link("Case packs", "/case-packs"),
    link("All categories", "/categories"),
    link("How to order", "/how-to-buy"),
    link("How it works", "/how-it-works"),
    link("About us", "/about"),
    link("Volume & enterprise buyers", "/volume-buyers"),
    "",
    "## Shop by retailer",
    "",
    ...retailerCollections.map((c) => link(c.title, `/collections/${c.slug}`, c.tagline)),
    "",
    "## Frequently asked questions",
    "",
    ...retailerCollections.flatMap((c) => (c.faq ?? []).slice(0, 2)).concat(COLLECTIONS.find((c) => c.faq)?.faq?.slice(-2) ?? [])
      .filter((f, i, all) => all.findIndex((x) => x.q === f.q) === i)
      .flatMap((f) => [`### ${f.q}`, "", f.a, ""]),
    "## Collections",
    "",
    ...COLLECTIONS.filter((c) => !c.retailer).map((c) => link(c.title, `/collections/${c.slug}`, c.tagline)),
    "",
    "## Buying guides",
    "",
    ...guides.map((g) => link(g.title, `/guides/${g.slug}`, g.excerpt)),
    "",
    "## Help center",
    "",
    ...help.map((h) => link(h.title, `/help/${h.slug}`, h.excerpt)),
    "",
    "## Blog",
    "",
    link("The Loading Dock (blog)", "/blog"),
    ...posts.slice(0, 20).map((p) => link(p.title, `/blog/${p.slug}`, p.excerpt)),
    "",
    "## Policies",
    "",
    ...legal.map((l) => link(l.title, `/legal/${l.slug}`)),
    ...(pages.length ? ["", "## More pages", "", ...pages.map((pg) => link(pg.title, `/p/${pg.slug}`, pg.excerpt || undefined))] : []),
    "",
    "## Optional",
    "",
    link("Sitemap (XML)", "/sitemap.xml"),
    link("Site map", "/site-map"),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600" },
  });
}
