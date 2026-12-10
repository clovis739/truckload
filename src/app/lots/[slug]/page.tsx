import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import LOT_REDIRECTS from "@/content/lot-redirects.json";
import RETIRED_PATHS from "@/content/retired-product-paths.json";

/** Old lot addresses (renamed, or duplicates merged into another lot) → current slug. Permanent (308) redirects. */
const movedTo = (slug: string): string | undefined => {
  const retired = RETIRED_PATHS as Record<string,string>;
  const next = (LOT_REDIRECTS as Record<string,string>)[slug];
  return retired[slug] || (next ? retired[next] || `/lots/${next}` : undefined);
};
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";

/** Other listed lots whose search title would read the same (cached 5 min; it only shapes the page title). */
const countTitleTwins = cachedPublic((lotId: string, title: string, prefix: string) =>
  db.lot.count({ where: { title: prefix ? { startsWith: prefix } : { equals: title }, status: { not: "DRAFT" }, NOT: { id: lotId } } }), "lot-title-twins");

/** Latest 3 public reviews for the seller (cached 5 min; reviews are public). */
const sellerReviews = cachedPublic((sellerId: string) =>
  db.review.findMany({ where: { sellerId }, include: { user: { select: { businessName: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 3 }), "seller-reviews");
import { getPublicLot, getRelatedCards } from "@/lib/storefront-products";
import { getSession } from "@/lib/auth";
import { LotCard } from "@/components/LotCard";
import { LotPurchaseActions } from "@/components/lot/LotPurchaseActions";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Stars } from "@/components/Stars";
import { ConditionBadge } from "@/components/ConditionBadge";
import { LotGallery } from "@/components/lot/LotGallery";
import { SampleCustomerReviews } from "@/components/content/SampleCustomerReviews";
import { lotImages } from "@/lib/lotImages";
import { ShippingEstimator } from "@/components/lot/ShippingEstimator";
import { ManifestTable } from "@/components/lot/ManifestTable";
import { CopyLink } from "@/components/lot/CopyLink";
import { GaEvent } from "@/components/analytics/GaEvent";
import { gaMoney, type GaItem } from "@/lib/analytics";
import { NextIcon } from "@/components/Icons";
import { getI18n } from "@/i18n/server";
import { getSetting } from "@/lib/settings";
import { requestSiteUrl } from "@/lib/site-url";
import { Check, Star, MessageCircle } from "lucide-react";
import {
  CONDITIONS,
  LOT_SIZES,
  money,
  pctOfRetail,
  purchasePrice,
  isQuoteOnly,
  timeAgo,
} from "@/lib/format";
import { compareAtPrice } from "@/lib/sale";
import { JsonLd, breadcrumbJsonLd, lotIndexable, lotNumber, pageMetadata, productJsonLd } from "@/lib/seo";

type Params = Promise<{ slug: string }>;

/** Snippets under ~110 characters waste search space: add a line saying what kind of lot this is. */
const fillDescription = (text: string, more: string) => (text.length < 110 ? `${text} ${more}` : text);

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const { t, locale, lh } = await getI18n();
  const moved = movedTo(slug);
  if (moved) permanentRedirect(lh(moved));
  const lot = await getPublicLot(slug);
  if (!lot || lot.status === "DRAFT") return { title: t("Lot not found"), robots: { index: false } };
  const cond = t(CONDITIONS[lot.condition]?.label ?? lot.condition);
  const fit = (suffix: string) => {
    const room = Math.max(24, 60 - suffix.length);
    return lot.title.length <= room ? lot.title : `${lot.title.slice(0, room - 1).replace(/\s+\S*$/, "")}…`;
  };
  let suffix = ` — ${cond} · ${isQuoteOnly(lot) ? t("Contact for price") : money(lot.priceCents)}`;
  let short = fit(suffix);
  // Lots whose search title would read the same as another lot's (same title, or the same start once shortened)
  // get their lot number added, so each result in Google is distinct.
  const twins = await countTitleTwins(lot.id, lot.title, short.endsWith("…") ? short.slice(0, -1) : "");
  if (twins) {
    suffix += ` · #${lotNumber(lot)}`;
    short = fit(suffix);
  }
  const priceBit = isQuoteOnly(lot) ? t("Contact for price") : lot.status === "ACTIVE" ? t("{price}, in stock.", { price: money(lot.priceCents) }) : t("Sold out.");
  // Lead with this lot's own manifest: the two lines with the highest extended retail (qty × unit MSRP).
  const top = [...lot.manifest]
    .sort((a, b) => b.qty * b.unitMsrpCents - a.qty * a.unitMsrpCents)
    .slice(0, 2)
    .map((m) => (m.qty > 1 ? `${m.qty}× ${m.name}` : m.name));
  const units = lot.units > 0 ? t("{n} units", { n: lot.units.toLocaleString("en-US") }) : t("Assorted inventory");
  const size = lot.palletCount > 1 ? t(" on {n} pallets", { n: lot.palletCount }) : lot.lotSize === "CASE" ? t(" (case pack)") : "";
  // No manifest and no unit count (some imported lots): open with the start of the lot's own description instead.
  const blurb = lot.description.replace(/\s+/g, " ").trim();
  const opening = blurb.length > 110 ? `${blurb.slice(0, 110).replace(/\s+\S*$/, "")}…` : blurb;
  const lead = top.length
    ? `${units}${size} ${t("incl.")} ${top.join(" & ")}${lot.manifest.length > 2 ? t(" + more") : ""}.`
    : lot.units > 0 || !opening ? `${units}${size}.` : opening;
  const pct = pctOfRetail(lot.priceCents, lot.msrpCents);
  // Led by this lot's own data (units, manifest, condition, price), so each snippet is specific to the lot even when
  // its free-text description is supplier copy shared with other sites.
  const retailBit = lot.msrpCents > 0 && pct > 0 ? ` · ${t("{pct}% of {retail} retail", { pct, retail: money(lot.msrpCents) })}` : "";
  return pageMetadata({
    title: `${short}${suffix}`,
    absoluteTitle: true,
    description: fillDescription(`${lead} ${cond}${retailBit} · ${priceBit} ${t("Ships from {place}.", { place: lot.shipsFrom })}`, t("Wholesale {category} liquidation lot for resellers, sold at one fixed price.", { category: lot.category ? t(lot.category.name).toLowerCase() : t("general merchandise") })),
    path: `/lots/${slug}`,
    image: `/lots/${slug}/opengraph-image`,
    imageAlt: lot.title,
    // Sold-out lots more than SOLD_INDEX_DAYS past their sale stay reachable
    // for buyers but drop out of search results (the sitemap applies the same rule via lotIndexable()).
    // Spanish lot pages keep working for visitors but stay out of Google: lot titles and descriptions are English,
    // so Google treats them as duplicates of the English page. No hreflang either (see sitemap.ts).
    noIndex: !lotIndexable(lot) || locale === "es",
    localized: false,
  });
}

const SECTIONS = [
  ["overview", "Overview"],
  ["manifest", "Manifest"],
  ["shipping", "Shipping"],
  ["terms", "Payment & terms"],
  ["reviews", "Reviews"],
] as const;

export default async function LotPage({ params }: { params: Params }) {
  const { slug } = await params;
  const moved = movedTo(slug);
  if (moved) permanentRedirect((await getI18n()).lh(moved));
  const lot = await getPublicLot(slug);
  if (!lot || lot.status === "DRAFT") notFound();
  const { t, lh } = await getI18n();

  const [session, business, siteUrl] = await Promise.all([getSession(), getSetting("business"), requestSiteUrl()]);
  const [saved, reviews, me, related] = await Promise.all([
    session ? db.favorite.findUnique({ where: { userId_lotId: { userId: session.userId, lotId: lot.id } } }) : null,
    sellerReviews(lot.sellerId),
    session ? db.user.findUnique({ where: { id: session.userId }, select: { shipPostal: true } }) : null,
    getRelatedCards(lot.categoryId, lot.id),
  ]);

  const buyPrice = purchasePrice(lot);
  const quoteOnly = isQuoteOnly(lot);
  const phone = (business.whatsapp ?? "").replace(/\D/g, "");
  const quoteHref = /^\d{7,15}$/.test(phone)
    ? `https://wa.me/${phone}?text=${encodeURIComponent(`${t("Request a quote")}: ${lot.title}\n${siteUrl}/lots/${lot.slug}`)}`
    : lh(`/contact?lot=${lot.id.slice(-6).toUpperCase()}`);
  const pct = pctOfRetail(lot.priceCents, lot.msrpCents);
  const perUnit = lot.units > 0 && lot.priceCents > 0 ? Math.round(lot.priceCents / lot.units) : null;
  const lotNo = lot.id.slice(-6).toUpperCase();
  const top = lot.manifest.slice(0, 3);
  const topShare = lot.msrpCents ? Math.round((top.reduce((a, m) => a + m.qty * m.unitMsrpCents, 0) / lot.msrpCents) * 100) : 0;

  const facts: [string, string][] = [
    [t("Lot #"), lotNo],
    [t("SKU"), lot.sku],
    ...(lot.msrpCents > 0 ? [[t("Est. retail"), money(lot.msrpCents)] as [string, string]] : []),
    ...(lot.units > 0 ? [[t("Units"), lot.units.toLocaleString()] as [string, string]] : []),
    [t("Condition"), lot.sourceCondition || t(CONDITIONS[lot.condition]?.label || lot.condition)],
    [t("Lot size"), t(LOT_SIZES[lot.lotSize]?.label ?? lot.lotSize)],
    [t("Pallets"), lot.lotSize === "CASE" ? "—" : lot.palletCount > 0 ? String(lot.palletCount) : t("Not specified")],
    ...(lot.weightLbs > 0 ? [[t("Weight"), `${lot.weightLbs.toLocaleString()} ${t("lbs")}`] as [string, string]] : []),
    [t("FOB"), lot.shipsFrom],
    ...(lot.brand ? ([[t("Brand"), lot.brand]] as [string, string][]) : []),
    [t("Category"), lot.subcategory ? `${t(lot.category.name)} / ${t(lot.subcategory.name)}` : t(lot.category.name)],
    ...(perUnit !== null ? [[t("Price / unit"), money(perUnit, { cents: true })] as [string, string]] : []),
    ...(lot.sourceDelivery ? [[t("Delivery"), lot.sourceDelivery] as [string, string]] : []),
    [t("In stock"), quoteOnly ? t("Request a quote") : lot.status === "ACTIVE" ? String(lot.available) : t("Sold out")],
  ];

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/lots" },
    { name: lot.category.name, path: `/c/${lot.category.slug}` },
    ...(lot.subcategory ? [{ name: lot.subcategory.name, path: `/lots?category=${lot.category.slug}&sub=${lot.subcategory.slug}` }] : []),
    { name: lot.title, path: `/lots/${lot.slug}` },
  ];

  const gaItem: GaItem = {
    item_id: lot.sku,
    item_name: lot.title,
    price: gaMoney(buyPrice ?? lot.priceCents),
    item_category: lot.category.name,
    ...(lot.subcategory ? { item_category2: lot.subcategory.name } : {}),
  };

  return (
    <div className="container-pp py-8 sm:py-10">
      <JsonLd data={[productJsonLd(lot, lot.seller.name), breadcrumbJsonLd(crumbs)].filter((item): item is NonNullable<typeof item> => item !== null)} />
      <GaEvent name="view_item" params={{ currency: "USD", value: gaItem.price, items: [gaItem] }} />
      <nav className="mb-4 text-xs text-muted">
        <Link href={lh("/")} className="hover:underline">{t("Home")}</Link> /{" "}
        <Link href={lh("/lots")} className="hover:underline">{t("Shop")}</Link> /{" "}
        <Link href={lh(`/c/${lot.category.slug}`)} className="hover:underline">{t(lot.category.name)}</Link>
        {lot.subcategory && (
          <> / <Link href={lh(`/lots?category=${lot.category.slug}&sub=${lot.subcategory.slug}`)} className="hover:underline">{t(lot.subcategory.name)}</Link></>
        )}
      </nav>

      {/* Title row */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
            <ConditionBadge condition={lot.condition} />
            <span className="font-mono text-muted">{t("Lot #{n}", { n: lotNo })}</span>
            <span className="text-muted">· {t(lot.views === 0 ? "{n} view" : "{n} views", { n: lot.views + 1 })}</span>
          </div>
          <p className="mb-1 text-[13px] text-muted">{lot.brand || lot.seller.name}</p>
          <h1 className="break-words text-3xl font-bold leading-[1.15] tracking-[-0.025em] text-ink sm:text-4xl">{lot.title}</h1>
          <p className="mt-2 text-[15px] font-light text-muted">
            {lot.units > 0 ? `${t("{n} units", { n: lot.units.toLocaleString() })} · ` : ""}{lot.msrpCents > 0 ? `${t("{price} est. retail", { price: money(lot.msrpCents) })} · ` : ""}FOB: {lot.shipsFrom}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <FavoriteButton lotId={lot.id} saved={!!saved} back={lh(`/lots/${lot.slug}`)} />
          <CopyLink />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left column, top: gallery + key facts. On phones the purchase box follows right after this. */}
        <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-1">
          <LotGallery images={lotImages(lot)} />

          {/* Key facts */}
          <div className="rounded-xl border border-line bg-sand p-5 sm:p-6">
            <h2 className="mb-4 text-base font-semibold text-ink">{t("Lot details")}</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">{k}</dt>
                  <dd className="mt-0.5 truncate font-semibold text-ink" title={v}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Right column: sticky purchase box */}
        <aside className="min-w-0 space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 lg:col-start-2 lg:block lg:space-y-4 lg:row-span-2 lg:row-start-1 lg:self-start lg:[@media(min-height:560px)]:sticky lg:[@media(min-height:560px)]:top-[148px] lg:[@media(min-height:560px)]:max-h-[calc(100dvh-164px)] lg:[@media(min-height:560px)]:overflow-y-auto lg:[@media(min-height:560px)]:overscroll-contain">
          <div className="card space-y-4 p-5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">{t("Price")}</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.02em] text-ink tabular-nums sm:text-4xl">{quoteOnly ? t("Contact for price") : money(lot.priceCents)}</p>
              {compareAtPrice(lot) > 0 && <p className="mt-1 text-sm text-muted">{t("Original price")} <span className="line-through">{money(compareAtPrice(lot))}</span></p>}
              <p className="break-words text-sm text-muted">
                {perUnit !== null ? <>{money(perUnit, { cents: true })} {t("per unit")} ·{" "}</> : null}
                {quoteOnly ? t("Confirm the truckload price and availability with our team.") : buyPrice !== null ? <span className="font-semibold text-moss">{lot.available > 1 ? t("{n} in stock", { n: lot.available }) : t("In stock")}</span> : t("Sold out")}
              </p>
            </div>

            {buyPrice !== null ? (
              <LotPurchaseActions lot={{ id: lot.id, slug: lot.slug, title: lot.title, available: lot.available, unitCents: buyPrice }} gaItem={gaItem} whatsapp={business.whatsapp} siteUrl={siteUrl} />
            ) : null}
            {quoteOnly ? <a href={quoteHref} className="btn-primary w-full"><MessageCircle aria-hidden className="h-4 w-4" />{t("Request a quote")}</a> : null}
            {buyPrice === null && !quoteOnly ? (
              <div className="space-y-2">
                <p className="rounded-lg bg-sand p-3 text-center text-sm font-semibold">{t("This lot has sold out.")}</p>
                <Link href={lh(`/c/${lot.category.slug}`)} className="btn-ghost w-full py-2.5 text-sm">{t("Shop similar {name}", { name: t(lot.category.name) })}</Link>
              </div>
            ) : null}

            <ul className="space-y-1.5 pt-4 text-xs text-ink/75">
              {lot.manifest.length > 0 && <li className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" /><span>{t("Full manifest — {skus} SKUs, {units} units", { skus: lot.manifest.length, units: lot.units.toLocaleString() })}</span></li>}
              {lot.msrpCents > 0 && <li className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" /><span>{t("Est. retail {price} ({pct}% of retail)", { price: money(lot.msrpCents), pct })}</span></li>}
              <li className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" /><span>{t("Sold & shipped by {name}", { name: lot.seller.name })} · <Star aria-hidden className="inline-block h-[1em] w-[1em] fill-signal align-[-0.125em] text-signal" /> {lot.seller.rating.toFixed(1)}</span></li>
              <li className="flex items-start gap-2"><Check aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" /><span>{t("Pay with the methods available at checkout")}</span></li>
            </ul>
          </div>

          <ShippingEstimator
            pickup={lot.seller.pickup}
            defaultZip={me?.shipPostal}
            line={{
              sellerId: lot.sellerId,
              sellerName: lot.seller.name,
              shipsFrom: lot.shipsFrom,
              lotSize: lot.lotSize,
              palletCount: lot.palletCount,
              weightLbs: lot.weightLbs,
              quantity: 1,
              priceCents: buyPrice ?? lot.priceCents,
            }}
          />
        </aside>

        {/* Left column, below: detail sections */}
        <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-2">
          {/* Section nav */}
          <nav aria-label={t("On this page")} className="-mx-1 flex gap-2 overflow-x-auto overscroll-x-contain px-1 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SECTIONS.filter(([id]) => id !== "manifest" || lot.manifest.length > 0).map(([id, label]) => (
              <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:border-navy hover:bg-navy hover:text-white focus-visible:bg-navy focus-visible:text-white focus-visible:outline-none">{t(label)}</a>
            ))}
          </nav>

          <section id="overview" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-[-0.02em]">{t("Overview")}</h2>
            <p className="whitespace-pre-line leading-relaxed text-ink/85">{lot.description}</p>
            {(lot.msrpCents > 0 || lot.manifest.length > 0) && <div className="grid gap-3 sm:grid-cols-3">
              {lot.msrpCents > 0 && <>
              <div className="rounded-xl border border-line bg-sand p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("Price vs. retail")}</p>
                <p className="text-2xl font-bold tracking-[-0.02em]">{pct}%</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full bg-signal" style={{ width: `${Math.min(100, pct)}%` }} /></div>
              </div>
              <div className="rounded-xl border border-line bg-sand p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("Top 3 lines")}</p>
                <p className="text-2xl font-bold tracking-[-0.02em]">{topShare}%</p>
                <p className="text-xs text-muted">{t("of the lot's retail value")}</p>
              </div>
              </>}
              {lot.manifest.length > 0 &&
              <div className="rounded-xl border border-line bg-sand p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("Distinct items")}</p>
                <p className="text-2xl font-bold tracking-[-0.02em]">{lot.manifest.length}</p>
                <p className="text-xs text-muted">{t("SKUs on the manifest")}</p>
              </div>}
            </div>}
            <div className="rounded-xl border border-line bg-white p-4 text-sm">
              <p className="font-semibold">{t("Condition")}: {lot.sourceCondition || t(CONDITIONS[lot.condition]?.label ?? "")}</p>
              {!lot.externalSku && <p className="mt-1 text-ink/75">{t(CONDITIONS[lot.condition]?.note ?? "")} {t("Lots are sold as-is according to this grade.")}</p>}
              {lot.externalSku && <p className="mt-1 text-ink/75">{t("Product assortment and packaging may vary. Review the description and photos before ordering.")}</p>}
            </div>
            {top.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">{t("Highest-value items")}</p>
                <ul className="grid gap-2 sm:grid-cols-3">
                  {top.map((m) => (
                    <li key={m.id} className="rounded-xl border border-line bg-white p-3 text-sm">
                      <p className="line-clamp-1 font-medium">{m.name}</p>
                      <p className="text-xs text-muted">{m.qty} × {money(m.unitMsrpCents)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {lot.manifest.length > 0 && <section id="manifest" className="scroll-mt-24">
            <h2 className="mb-3 text-2xl font-bold tracking-[-0.02em]">{t("Manifest")}</h2>
            <ManifestTable rows={lot.manifest} csvHref={`/lots/${lot.slug}/manifest.csv`} />
            <p className="mt-2 text-xs text-muted">{t("Manifests are prepared by our team. Small count variances are normal; see the Return & Refund Policy if something doesn't match.")}</p>
          </section>}

          <section id="shipping" className="scroll-mt-24 space-y-3">
            <h2 className="text-2xl font-bold tracking-[-0.02em]">{t("Shipping")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="card p-4 text-sm">
                <p className="font-semibold">{t(lot.lotSize === "CASE" ? "Parcel delivery" : lot.lotSize === "TRUCKLOAD" ? "Full truckload" : "LTL freight")}</p>
                <p className="mt-1 text-ink/75">
                  {lot.externalSku
                    ? t("Shipping weight and packaging dimensions are not confirmed for this listing. Contact us if you need an exact freight quote before ordering.")
                    : lot.lotSize === "CASE"
                    ? t("Ships in sealed cartons by parcel carrier. No dock needed.")
                    : lot.lotSize === "TRUCKLOAD"
                      ? t("{n} pallets on a 53' trailer. A loading dock and forklift are required.", { n: lot.palletCount })
                      : t(lot.palletCount > 1 ? "{n} standard 48×40 pallets, about {lbs} lbs each. Liftgate available if you don't have a dock." : "{n} standard 48×40 pallet, about {lbs} lbs each. Liftgate available if you don't have a dock.", { n: lot.palletCount, lbs: Math.round(lot.weightLbs / Math.max(1, lot.palletCount)).toLocaleString() })}
                </p>
              </div>
              <div className="card p-4 text-sm">
                <p className="font-semibold">{t("Flat $100 shipping")}</p>
                <p className="mt-1 text-ink/75">{t("One $100 fee per order, however many lots you buy. Tracking appears on your order page once it ships.")}</p>
              </div>
            </div>
            <p className="text-xs text-muted">{t("Shipping is $100 per order, including liftgate and residential delivery where applicable. Inspect pallets and note any damage on the delivery receipt before signing.")}</p>
          </section>

          <section id="terms" className="scroll-mt-24 space-y-3">
            <h2 className="text-2xl font-bold tracking-[-0.02em]">{t("Payment & terms")}</h2>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {[
                ["Payment", "Choose an available payment method at checkout. We confirm payment before shipping."],
                ["Checkout", "Pay the listed price plus freight. We confirm and prepare your order within one business day."],
                ["Sales tax", "Charged where applicable unless a valid resale certificate is on file."],
                ["Returns", "15-day returns (60 days for orders placed November 1 through December 31 each year) with written approval. Sold per the condition grade; see the Return & Refund Policy."],
              ].map(([h, d]) => (
                <li key={h} className="rounded-xl border border-line bg-white p-4">
                  <p className="font-semibold">{t(h)}</p>
                  <p className="text-ink/75">{t(d)}</p>
                </li>
              ))}
            </ul>
            <p className="text-xs"><Link href={lh("/legal/returns-and-disputes")} className="font-semibold text-signal-dark hover:underline">{t("Return & Refund Policy")}</Link> · <Link href={lh("/how-to-buy")} className="font-semibold text-signal-dark hover:underline">{t("How ordering works")}</Link></p>
          </section>

          <section id="reviews" className="scroll-mt-24 grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="card p-5">
              <p className="font-display text-lg font-bold">{t("Questions about this lot?")}</p>
              <p className="mt-1 text-sm text-ink/75">
                {t("Ask our team about photos, testing or freight. Quote lot #{lot} and we'll reply within one business day.", { lot: lotNo })}
              </p>
              <p className="mt-3 flex items-center gap-1 text-xs text-muted">
                <Stars value={lot.seller.rating} /> {lot.seller.rating.toFixed(1)} {t(lot.seller._count.reviews === 1 ? "from {n} customer review" : "from {n} customer reviews", { n: lot.seller._count.reviews })}
              </p>
              <Link href={lh(`/contact?lot=${lotNo}`)} className="btn-ghost mt-4 py-2 text-xs"><MessageCircle aria-hidden className="h-3.5 w-3.5" /> {t("Ask a question")}</Link>
            </div>
            <div className="space-y-3">
              <h2 className="text-2xl font-bold tracking-[-0.02em]">{t("Customer reviews")}</h2>
              {reviews.length === 0 && <p className="text-sm text-muted">{t("No reviews yet.")}</p>}
              {reviews.map((r) => (
                <div key={r.id} className="card p-4">
                  <div className="flex items-center justify-between"><Stars value={r.rating} /><span className="text-xs text-muted">{timeAgo(r.createdAt)}</span></div>
                  <p className="mt-1 text-sm">{r.body}</p>
                  <p className="mt-1 text-xs font-semibold text-muted">{r.user.businessName ?? r.user.name}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

      </div>

      <SampleCustomerReviews className="py-10" />
      {related.length > 0 && (
        <section className="mt-14">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <h2 className="font-display text-2xl font-bold">{t("Similar lots")}</h2>
            <Link href={lh(`/c/${lot.category.slug}`)} className="text-sm font-semibold text-signal-dark hover:underline">{t("More {name}", { name: t(lot.category.name) })}<NextIcon /></Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{related.map((l) => <LotCard key={l.id} lot={l} />)}</div>
        </section>
      )}
    </div>
  );
}
