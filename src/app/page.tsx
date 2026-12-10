import Link from "next/link";
import type { ReactNode } from "react";
import { getHomeInventory, getPublicCards } from "@/lib/storefront-products";
import { getPublicStore as getStore } from "@/lib/store";
import { LotCard } from "@/components/LotCard";
import { Photo } from "@/components/Photo";
import { PHOTOS, LOT_SIZE_PHOTOS } from "@/content/photos";
import { homeHeroPhoto } from "@/content/home-hero";
import { SiteImage } from "@/components/content/SiteImage";
import { HeroBackground } from "@/components/content/HeroBackground";
import { HeroMockups } from "@/components/content/HeroMockups";
import { HomeAppSection } from "@/components/content/HomeAppSection";
import { categoryImage, getVisibleCategories } from "@/lib/catalog";
import { CONDITIONS, LOT_SIZES } from "@/lib/format";
import { COLLECTIONS } from "@/lib/collections";
import { getPublishedGuides, getPublishedPosts } from "@/lib/content";
import { getSettings, homeSectionOrder, type HomeSectionKey } from "@/lib/settings";
import { resolveImageRef } from "@/lib/imageRef";
import { NextIcon } from "@/components/Icons";
import { SmartLink } from "@/components/NavDropdown";
import { CountUp } from "@/components/motion/CountUp";
import { ArrowRight, MapPin, MessageCircle } from "lucide-react";
import { whatsappHref } from "@/components/ContactDetails";
import { pageMetadata } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { SiteFaq } from "@/components/content/SiteFaq";
import { GoogleReviews } from "@/components/content/GoogleReviews";
import { SampleCustomerReviews } from "@/components/content/SampleCustomerReviews";
import { Pager, pageCount, pageParam } from "@/components/ui/Pager";
import { RevealGrid } from "@/components/browse/RevealGrid";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { seo } = await getSettings();
  return pageMetadata({
    // Admin → SEO → Default title (keyword first, brand last), e.g. "Liquidation Pallets & Truckloads | Prime Source Liquidators".
    title: seo.defaultTitle,
    absoluteTitle: true,
    description: seo.defaultDescription || undefined,
    path: "/",
  });
}

/** Lots per page in the paginated home sections ("Recently added" ?recent=, "Best value" ?value=). */
const HOME_PER_PAGE = 8;

/** Full-bleed sections carry their own padding; plain container sections share spacing with neighbours. */
const BANDS = new Set<HomeSectionKey>(["categories", "howItWorks"]);
const CARD_GROUP = new Set<HomeSectionKey>(["aboutCard", "contactCard"]);

type Unit = { kind: "single"; key: HomeSectionKey } | { kind: "collections"; guides: boolean } | { kind: "cards"; keys: HomeSectionKey[] };
type UnitKind = "band" | "plain" | "cards" | "blog" | null;

function Head({ title, subtitle, link, h2 = "h-section" }: { title: string; subtitle?: string; link?: ReactNode; h2?: string }) {
  if (!link && !subtitle) return <h2 className={`mb-8 ${h2}`}>{title}</h2>;
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      {subtitle ? (
        <div>
          <h2 className={h2}>{title}</h2>
          <p className="mt-2 max-w-2xl font-light text-muted">{subtitle}</p>
        </div>
      ) : (
        <h2 className={h2}>{title}</h2>
      )}
      {link}
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ recent?: string; value?: string }> }) {
  const sp = await searchParams;
  const { t, lh } = await getI18n();
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const [active, categories, store, settings, posts, guides] = await Promise.all([
    getHomeInventory(),
    getVisibleCategories(),
    getStore(),
    getSettings(),
    getPublishedPosts(),
    getPublishedGuides(),
  ]);
  // Small cached summaries drive statistics and selection; full cards are fetched only for the displayed lots.
  const listed = active.length;
  const inStock = active.filter(lot => lot.status === "ACTIVE" && lot.priceCents > 0).length;
  const newThisWeek = active.filter(lot => lot.createdAt >= weekAgo).length;
  const retailValue = active.reduce((sum, lot) => sum + lot.msrpCents, 0);
  const home = settings.home;
  const biz = settings.business;
  const waHref = biz.whatsapp ? whatsappHref(biz.whatsapp) : "";
  const visit = [[biz.addressStreet, biz.addressCity, biz.addressRegion].filter(Boolean).join(", "), biz.hours].filter(Boolean).join(" · ");
  const sec = home.sections;
  // "Recently added": every in-stock lot, newest first, paginated with ?recent=.
  const recentPage = pageParam(sp.recent, pageCount(listed, HOME_PER_PAGE));
  const recentSummaries = active.slice((recentPage - 1) * HOME_PER_PAGE, recentPage * HOME_PER_PAGE);
  // "Best value": published, priced truckloads, excluding the first recently-added page.
  const newest = new Set(active.slice(0, HOME_PER_PAGE).map((l) => l.id));
  const valueAll = active.filter((l) => l.status === "ACTIVE" && l.lotSize === "TRUCKLOAD" && l.priceCents > 0 && !newest.has(l.id)).sort((a, b) => (a.priceCents / a.msrpCents - b.priceCents / b.msrpCents) || a.priceCents - b.priceCents);
  const valuePage = pageParam(sp.value, pageCount(valueAll.length, HOME_PER_PAGE));
  const valueSummaries = valueAll.slice((valuePage - 1) * HOME_PER_PAGE, valuePage * HOME_PER_PAGE);
  // Hero/phone previews stay populated with the newest purchasable products, independent of grid pagination.
  const showcaseSummaries = active.filter(lot => lot.status === "ACTIVE" && lot.priceCents > 0).slice(0, 4);
  const cards = await getPublicCards([...new Set([...recentSummaries, ...valueSummaries, ...showcaseSummaries].map(l => l.id))]);
  const cardById = new Map(cards.map(l => [l.id, l]));
  const recent = recentSummaries.flatMap(l => { const card = cardById.get(l.id); return card ? [card] : []; });
  const bestValue = valueSummaries.flatMap(l => { const card = cardById.get(l.id); return card ? [card] : []; });
  const showcase = showcaseSummaries.flatMap(l => { const card = cardById.get(l.id); return card ? [card] : []; });
  const populatedCategories = categories.filter(category => category.lotCount > 0).sort((a, b) => b.lotCount - a.lotCount);
  const heroLinks = [...new Map([
    ...home.heroLinks.filter(link => !["/pallets", "/case-packs"].includes(link.href)),
    ...populatedCategories.slice(0, 4).map(category => ({ label: t(category.name), href: `/c/${category.slug}` })),
  ].map(link => [link.href, link])).values()];
  // Each section's pager keeps the other section's page.
  const keep = { recent: recentPage > 1 ? recentPage : undefined, value: valuePage > 1 ? valuePage : undefined };
  const sizeCount = (k: string) => active.filter(lot => lot.lotSize === k).length;

  const stats: [ReactNode, string][] = [];
  if (home.stats.liveAuctions) stats.push([<CountUp key="n" value={inStock} />, t("lots in stock")]);
  if (home.stats.endingHour) stats.push([<CountUp key="n" value={newThisWeek} />, t("new this week")]);
  if (home.stats.retailValue) stats.push([<CountUp key="n" value={retailValue} format="money" />, t("retail value listed")]);
  if (home.stats.typicalPrice && home.stats.typicalPriceValue) stats.push([home.stats.typicalPriceValue, home.stats.typicalPriceLabel]);

  // Enabled sections in display order, grouped into layout units (collections + guides and the
  // recently-sold / about / contact cards share a row when they are next to each other).
  // "Recently sold" and "Shop by condition" are no longer shown on the home page, whatever the settings say.
  const HIDDEN = new Set<HomeSectionKey>(["recentlySold", "conditions"]);
  const keys = homeSectionOrder(home).filter((k) => !HIDDEN.has(k) && sec[k].enabled);
  const units: Unit[] = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === "collections") {
      const withGuides = keys[i + 1] === "guides";
      units.push({ kind: "collections", guides: withGuides });
      if (withGuides) i++;
    } else if (CARD_GROUP.has(k)) {
      const run: HomeSectionKey[] = [k];
      while (i + 1 < keys.length && CARD_GROUP.has(keys[i + 1])) run.push(keys[++i]);
      units.push({ kind: "cards", keys: run });
    } else units.push({ kind: "single", key: k });
  }
  const kindOf = (u: Unit | undefined): UnitKind => (!u ? null : u.kind === "cards" ? "cards" : u.kind === "single" && BANDS.has(u.key) ? "band" : u.kind === "single" && u.key === "blog" ? "blog" : "plain");
  /** Top padding for a plain section: its own when it follows a band (or opens the page), else the neighbour's bottom padding. */
  const top = (prev: UnitKind) => (prev === null || prev === "band" ? "pt-12" : "");

  const aboutCard = (
    <Link key="aboutCard" href={lh("/about")} className="group card block p-5 sm:p-6 transition">
      <p className="label">{sec.aboutCard.title}</p>
      <p className="font-display text-xl font-bold">{store.name}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><MapPin aria-hidden className="h-4 w-4" /> {t("Shipping nationwide across the US")}</p>
      <p className="mt-3 text-sm text-ink/75">{sec.aboutCard.subtitle || store.bio}</p>
      <span className="mt-4 inline-flex items-center font-semibold text-signal-dark">{t("About us")}<NextIcon /></span>
    </Link>
  );
  const contactCard = (
    <Link key="contactCard" href={lh("/contact")} className="group card block bg-sand p-5 sm:p-6 transition">
      <p className="font-display text-lg font-bold">{sec.contactCard.title}</p>
      {sec.contactCard.subtitle && <p className="mt-1 text-sm text-ink/70">{sec.contactCard.subtitle}</p>}
      <span className="mt-4 inline-flex items-center font-semibold text-signal-dark">{t("Contact our team")}<NextIcon /></span>
    </Link>
  );
  const guideChips = (className: string) => (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-sm font-semibold">{sec.guides.title}</span>
      {guides.map((g) => (
        <Link key={g.slug} href={lh(`/guides/${g.slug}`)} className="rounded-full bg-white px-3 py-1.5 text-sm">{g.title}</Link>
      ))}
      {sec.guides.subtitle && <span className="basis-full text-sm text-muted">{sec.guides.subtitle}</span>}
    </div>
  );

  function renderSingle(key: HomeSectionKey, prev: UnitKind, next: UnitKind): ReactNode {
    const s = sec[key];
    switch (key) {
      case "closingSoon":
        return (
          <section key={key} id="recently-added" className={`container-pp scroll-mt-24 pb-12 ${top(prev)}`}>
            <Head title={s.title} subtitle={s.subtitle} link={<Link href={lh("/lots")} className="text-sm font-semibold text-signal-dark hover:underline">{t("See all new lots")}<NextIcon /></Link>} />
            {recent.length ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{recent.map((l, i) => <LotCard key={l.id} lot={l} priority={recentPage === 1 && i < 2} />)}</div>
            ) : (
              <p className="card p-6 text-center text-muted">{t("No lots in stock right now. New pallets are listed every week.")}</p>
            )}
            <Pager base="/" params={keep} param="recent" hash="recently-added" page={recentPage} perPage={HOME_PER_PAGE} total={listed} className="mt-8" />
          </section>
        );
      case "lotSizes":
        return (
          <section key={key} className={`container-pp pb-12 ${top(prev)}`}>
            <Head title={s.title} subtitle={s.subtitle} />
            <div className="grid gap-5 md:grid-cols-3">
              {([["CASE", "/case-packs"], ["PALLET", "/pallets"], ["TRUCKLOAD", "/truckloads"]] as const).map(([k, href], i) => (
                <Link key={k} href={lh(href)} className="group card flex flex-col overflow-hidden">
                  <div className="pp-img aspect-[16/9] bg-sand"><Photo photo={PHOTOS[LOT_SIZE_PHOTOS[k]]} width={480} ratio={16 / 9} sizes="(max-width: 767px) 100vw, 33vw" className="h-full w-full" /></div>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <p className="text-[13px] font-medium tracking-[-0.02em] text-signal tabular-nums">{String(i + 1).padStart(2, "0")}</p>
                    <p className="mt-1 text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl">{t(LOT_SIZES[k].plural)}</p>
                    <p className="mt-2 text-[15px] font-light text-muted">{t(LOT_SIZES[k].note)}</p>
                    <p className="mt-auto pt-4 text-sm text-signal">{t("{n} listed", { n: sizeCount(k) })}<NextIcon /></p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      case "categories":
        return (
          <section key={key} >
            <div className="container-pp py-12">
              <Head title={s.title} subtitle={s.subtitle} link={<Link href={lh("/categories")} className="text-sm font-semibold text-signal-dark hover:underline">{t("All categories")}<NextIcon /></Link>} />
              <RevealGrid className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {categories.map((c) => (
                  <Link key={c.id} href={lh(`/c/${c.slug}`)} className="group card flex items-center gap-3 p-3 transition">
                    <div className="pp-img h-14 w-14 shrink-0 rounded-xl"><SiteImage src={categoryImage(c)} alt="" width={56} ratio={1} sizes="56px" className="h-full w-full" /></div>
                    <div className="min-w-0">
                      <p className="truncate font-display font-semibold">{c.name}</p>
                      <p className="text-xs text-muted">{c.lotCount} lots</p>
                    </div>
                  </Link>
                ))}
              </RevealGrid>
            </div>
          </section>
        );
      case "buyNow":
        return (
          <section key={key} id="best-value" className={`container-pp scroll-mt-24 pb-12 ${top(prev)}`}>
            <Head title={s.title} subtitle={s.subtitle} link={<Link href={lh("/lots?sort=value")} className="text-sm font-semibold text-signal-dark hover:underline">{t("More great value")}<NextIcon /></Link>} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{bestValue.map((l) => <LotCard key={l.id} lot={l} />)}</div>
            <Pager base="/" params={keep} param="value" hash="best-value" page={valuePage} perPage={HOME_PER_PAGE} total={valueAll.length} className="mt-8" />
          </section>
        );
      case "howItWorks":
        return (
          <section key={key} className="bg-sand/60">
            <div className="container-pp py-14 sm:py-20">
              <div className="mb-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <p className="eyebrow">{t("The process")}</p>
                  <h2 className="h-section mt-4">{s.title}</h2>
                  {s.subtitle && <p className="mt-3 max-w-2xl font-light text-muted">{s.subtitle}</p>}
                </div>
                {home.howItWorksCta.label && <SmartLink href={home.howItWorksCta.href} className="text-[15px] text-signal hover:text-signal-dark">{home.howItWorksCta.label}<NextIcon /></SmartLink>}
              </div>
              <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {home.howItWorksSteps.map((step, i) => (
                  <li key={i} className="card p-6">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy text-sm text-white tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                      <span aria-hidden className="h-px flex-1 bg-linear-to-r from-tint to-transparent" />
                    </div>
                    <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-ink">{step.title}</h3>
                    <p className="mt-2 text-[15px] font-light text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        );
      case "conditions":
        return (
          <section key={key} id="conditions" className={`container-pp pb-12 ${top(prev)}`}>
            <Head title={s.title} subtitle={s.subtitle} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {Object.entries(CONDITIONS).map(([k, c]) => (
                <Link key={k} href={lh(`/lots?condition=${k}`)} className="card p-4 transition">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${c.tone}`}>{t(c.label)}</span>
                  <p className="mt-3 text-sm text-ink/75">{t(c.note)}</p>
                </Link>
              ))}
            </div>
          </section>
        );
      case "guides":
        return (
          <section key={key} className={`container-pp pb-12 ${top(prev)}`}>
            {guideChips("")}
          </section>
        );
      case "blog":
        return (
          <section key={key} className={`container-pp ${prev === "cards" ? "pt-14" : top(prev)} ${next ? "pb-12" : ""}`}>
            <Head title={s.title} subtitle={s.subtitle} h2="font-display text-2xl font-bold" link={<Link href={lh("/blog")} className="text-sm font-semibold text-signal-dark hover:underline">{t("Read the blog")}<NextIcon /></Link>} />
            <div className="grid gap-5 md:grid-cols-3">
              {posts.slice(0, 3).map((p) => (
                <Link key={p.slug} href={lh(`/blog/${p.slug}`)} className="card p-5">
                  <p className="label">{p.category}</p>
                  <p className="font-display text-lg font-bold leading-snug">{p.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{p.excerpt}</p>
                </Link>
              ))}
            </div>
          </section>
        );
      default:
        return null;
    }
  }

  function renderUnit(u: Unit, i: number): ReactNode {
    const prev = kindOf(units[i - 1]);
    const next = kindOf(units[i + 1]);
    if (u.kind === "single") return renderSingle(u.key, prev, next);
    if (u.kind === "collections") {
      const s = sec.collections;
      return (
        <section key="collections" className={`container-pp pb-12 ${top(prev)}`}>
          <Head title={s.title} subtitle={s.subtitle} link={<Link href={lh("/collections")} className="text-sm font-semibold text-signal-dark hover:underline">{t("All collections")}<NextIcon /></Link>} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COLLECTIONS.slice(0, 4).map((c) => (
              <Link key={c.slug} href={lh(`/collections/${c.slug}`)} className="rounded-2xl p-5 transition hover:-translate-y-0.5" style={{ background: `hsl(${c.hue} 45% 92%)` }}>
                <p className="font-display text-lg font-bold">{t(c.title)}</p>
                <p className="text-sm text-ink/70">{t(c.tagline)}</p>
              </Link>
            ))}
          </div>
          {u.guides && guideChips("mt-6")}
        </section>
      );
    }
    // About/contact cards.
    const cards = u.keys.map((k) => (k === "aboutCard" ? aboutCard : contactCard));
    const pad = `${top(prev)} ${next === "blog" || next === null ? "pb-6" : "pb-12"}`;
    return <section key="cards" className={`container-pp grid gap-6 md:grid-cols-2 ${pad}`}>{cards}</section>;
  }

  return (
    <>
      {/* Hero: light, with a soft blue mesh; copy + actions + live facts on the left, photo card on the right. */}
      <section className="relative overflow-hidden bg-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_85%_10%,rgba(63,114,229,0.16),transparent_70%),radial-gradient(45%_60%_at_0%_100%,rgba(220,232,253,0.7),transparent_70%)]" />
        <div data-hero className="container-pp relative grid grid-cols-1 items-center gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:py-20">
          <div className="min-w-0">
            {home.heroEyebrow && <p className="eyebrow">{home.heroEyebrow}</p>}
            <h1 className="mt-5 max-w-xl text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl lg:text-[56px]">{home.heroTitle}</h1>
            {home.heroSubtitle && <p className="mt-5 max-w-lg text-base font-light text-muted sm:text-[17px]">{home.heroSubtitle}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={lh("/lots")} className="group inline-flex h-[52px] items-center gap-3 rounded-full border border-line bg-white py-1 pl-1 pr-6 text-base font-semibold text-ink transition-colors hover:border-signal">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-signal text-white transition-transform group-hover:translate-x-0.5"><ArrowRight aria-hidden className="h-5 w-5" /></span>
                {t("Browse inventory")}
              </Link>
              {waHref ? (
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn-dark h-[52px] px-6 text-base">
                  <MessageCircle aria-hidden className="h-5 w-5" /> {t("WhatsApp Now")}
                </a>
              ) : (
                <Link href={lh("/contact")} className="btn-dark h-[52px] px-6 text-base">{t("Contact sales")}</Link>
              )}
            </div>
            {home.stats.enabled && stats.length > 0 && (
              <ul className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-6 sm:grid-cols-3">
                {stats.slice(0, 3).map(([n, l]) => (
                  <li key={l} className="min-w-0">
                    <p className="break-words text-[28px] font-bold leading-none tracking-[-0.02em] text-ink tabular-nums sm:text-[32px]">{n}</p>
                    <p className="mt-1.5 text-[13px] font-light text-muted">{l}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="relative min-w-0">
            <div className="relative" data-hero-products>
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy shadow-[0_8px_24px_rgba(0,55,112,0.08),0_24px_60px_rgba(0,55,112,0.12)]">
                <HeroBackground refStr={homeHeroPhoto(home.heroPhoto)} sizes="(max-width: 1023px) 100vw, 640px" />
                <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy/30" />
                {showcase[0] && (
                  <Link href={lh(`/lots/${showcase[0].slug}`)} className="absolute bottom-4 right-4 inline-flex sm:hidden max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-sm text-ink shadow-[0_8px_24px_rgba(0,55,112,0.12)] hover:text-signal-dark">
                    <span className="truncate">{showcase[0].title}</span>
                    <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
                  </Link>
                )}
              </div>
              <HeroMockups lots={showcase} inStock={inStock} newThisWeek={newThisWeek} />
            </div>
            {heroLinks.length > 0 && (
              <nav aria-label={t("Browse inventory")} data-hero-chips className={`mt-5 flex flex-wrap gap-2 text-sm ${showcase.length > 1 ? "sm:mt-14" : ""}`}>
                {heroLinks.map((l, i) => (
                  <SmartLink key={`${l.href}-${i}`} href={l.href} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-ink hover:border-signal hover:text-signal-dark">{l.label}</SmartLink>
                ))}
              </nav>
            )}
          </div>
        </div>
      </section>

      {units.map(renderUnit)}

      <GoogleReviews business={settings.business} />
      <SampleCustomerReviews />

      {/* Navy "talk to a person" band, the reference site's closing call to action. */}
      <section className="container-pp py-12">
        <div className="relative overflow-hidden rounded-2xl bg-navy px-6 py-10 text-white sm:px-10 sm:py-14">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_100%_0%,rgba(63,114,229,0.45),transparent_70%)]" />
          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
            <div>
              <p className="inline-flex rounded-full bg-white/12 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cfe0ff]">{t("Talk to a person")}</p>
              <h2 className="mt-4 text-3xl font-bold tracking-[-0.025em] sm:text-[40px] sm:leading-[1.1]">{sec.contactCard.title || t("Looking for something specific?")}</h2>
              <p className="mt-3 max-w-xl font-light text-white/75 sm:text-[17px]">{sec.contactCard.subtitle || t("Tell us the category, lot size and budget you have in mind. If it isn't listed yet, we'll tell you what's coming in.")}</p>
              {visit && <p className="mt-5 flex items-start gap-2 text-sm font-light text-white/85"><MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#cfe0ff]" /> {visit}</p>}
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              {waHref && (
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-navy hover:bg-tint">
                  <MessageCircle aria-hidden className="h-5 w-5" /> {t("WhatsApp Now")}
                </a>
              )}
              <Link href={lh("/contact")} className="inline-flex h-12 items-center rounded-full border border-white/40 px-6 font-semibold text-white hover:bg-white/10">{t("Contact sales")}</Link>
            </div>
          </div>
        </div>
      </section>
      <HomeAppSection lots={showcase} categories={populatedCategories} brand={biz.name || store.name} />
      <SiteFaq page="home" />
    </>
  );
}
