import { getPublicStore as getStore } from "@/lib/store";
import { getSetting } from "@/lib/settings";
import { JsonLd } from "@/components/JsonLd";
import { organizationJsonLd, siteKeywords, siteUrl, websiteJsonLd } from "@/lib/seo";

/**
 * Site-wide Organization (OnlineStore) + WebSite JSON-LD, rendered once from the root layout.
 * Contact facts: `business` settings; payment methods: the enabled ones at checkout; keywords: Admin → SEO.
 */
export async function SiteJsonLd() {
  const [store, business, checkout, seo] = await Promise.all([getStore(), getSetting("business"), getSetting("checkout"), getSetting("seo")]);
  const paymentMethods = (checkout.paymentMethods ?? []).filter((m) => m.enabled).map((m) => m.name);
  // Other names people search for: the business-profile name, the store record's name and the bare domain.
  const domain = new URL(siteUrl()).hostname.replace(/^www\./, "");
  const alternateNames = [business.name, store.name, /localhost|^\d/.test(domain) ? "" : domain].filter(Boolean);
  return <JsonLd data={[organizationJsonLd(store, business, { paymentMethods, keywords: siteKeywords(seo.keywords), alternateNames }), websiteJsonLd(store.name)]} />;
}
