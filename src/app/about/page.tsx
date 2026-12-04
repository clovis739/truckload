import Link from "next/link";
import { ArrowRight, BadgeCheck, Boxes, DollarSign, FileText, Leaf, MessageCircle, Package, Receipt, ShieldCheck, ShoppingCart, Star, Store, Tags, TrendingUp, Truck, type LucideIcon } from "lucide-react";
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";
import { getPublicStore as getStore } from "@/lib/store";
import { money } from "@/lib/format";
import { getPublishedGuides } from "@/lib/content";
import { getSetting, fillTokens } from "@/lib/settings";
import { Photo } from "@/components/Photo";
import { SiteImage } from "@/components/content/SiteImage";
import { HeroBackground } from "@/components/content/HeroBackground";
import { GUIDE_PHOTOS, photoFor } from "@/content/photos";
import { NextIcon } from "@/components/Icons";
import { SmartLink } from "@/components/NavDropdown";
import { JsonLd, pageMetadata, webPageJsonLd } from "@/lib/seo";
import { SiteFaq } from "@/components/content/SiteFaq";
import { GoogleReviews } from "@/components/content/GoogleReviews";
import { getI18n } from "@/i18n/server";
import { AboutGlanceSection } from "@/components/content/AboutGlanceSection";

export const generateMetadata = () => pageMetadata({
  title: "About us: truckload & pallet liquidation deals",
  description:
    "PalletPort sells manifested liquidation lots at fixed prices — returns, shelf pulls and overstock by the case, pallet or truckload, shipped across the US.",
  path: "/about",
});
export const dynamic = "force-dynamic";

function Arrow() {
  return <NextIcon />;
}

/** Icons stay with each card slot (cycled when the owner adds more cards in Admin → Site → About page). */
const TRANSPARENT_ICONS = [FileText, Tags, Truck, ShieldCheck];
const ADVANTAGE_ICONS = [BadgeCheck, Receipt, TrendingUp];
const THANKS_ICONS = [ShoppingCart, Store, MessageCircle];

/** Store-wide figures for the About page: one cached read (5 min) instead of seven queries per visit. */
const aboutStats = cachedPublic(async () => {
  const [lots, buyers, sold, reviews] = await Promise.all([
    db.lot.aggregate({ _count: { _all: true }, _sum: { msrpCents: true, units: true } }),
    db.user.count({ where: { role: "BUYER" } }),
    db.lot.count({ where: { status: "SOLD_OUT" } }),
    db.review.aggregate({ _count: { _all: true }, _avg: { rating: true } }),
  ]);
  return [
    buyers,
    lots._count._all,
    sold,
    { _sum: { msrpCents: lots._sum.msrpCents } },
    { _sum: { units: lots._sum.units } },
    reviews._count._all,
    { _avg: { rating: reviews._avg.rating } },
  ] as const;
}, "about-stats");

export default async function About() {
  const [store, about, guides, buyers, lotsListed, soldLots, retail, units, reviews, avgRating, checkout, business] = await Promise.all([
    getStore(),
    getSetting("about"),
    getPublishedGuides(),
    ...(await aboutStats()),
    getSetting("checkout"),
    getSetting("business"),
  ]);
  const { t, lh } = await getI18n();

  const stats: { n: string; label: string; href: string; icon: LucideIcon }[] = [
    { n: lotsListed.toLocaleString(), label: t("lots listed"), href: lh("/search"), icon: Boxes },
    { n: money(retail._sum.msrpCents ?? 0), label: t("retail value listed"), href: lh("/lots?sort=retail"), icon: DollarSign },
    { n: (units._sum.units ?? 0).toLocaleString(), label: t("units on manifests"), href: lh("/lots?sort=units"), icon: Package },
    { n: soldLots.toLocaleString(), label: t("lots sold"), href: lh("/lots?sold=1"), icon: ShoppingCart },
    { n: buyers.toLocaleString(), label: t("registered business buyers"), href: lh("/register"), icon: Store },
    { n: reviews ? (avgRating._avg.rating ?? 0).toFixed(1) : `${buyers.toLocaleString()}`, label: reviews ? t("average star rating from {n} customer reviews", { n: reviews }) : t("registered buyers"), href: lh("/search"), icon: Star },
  ];

  const heroImage = about.heroPhotos[0] || about.heroBg;
  const audiences = guides.map((g) => ({ href: lh(`/guides/${g.slug}`), title: g.title, text: g.excerpt, hue: g.hue ?? 24, slug: g.slug }));

  return (
    <>
      <JsonLd data={webPageJsonLd("AboutPage", t("About {name}", { name: store.name }), "/about", store.bio)} />
      {/* Hero: light with a soft blue mesh, like the homepage. */}
      <section className="relative overflow-hidden bg-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_85%_10%,rgba(63,114,229,0.16),transparent_70%),radial-gradient(45%_60%_at_0%_100%,rgba(220,232,253,0.7),transparent_70%)]" />
        <div className={`container-pp relative grid items-center gap-10 py-12 sm:py-16 ${heroImage ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""} lg:gap-14 lg:py-20`}>
          <div className="min-w-0">
            {about.heroEyebrow && <p className="eyebrow">{about.heroEyebrow}</p>}
            <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl lg:text-[56px]">{about.heroTitle}</h1>
            {about.heroIntro && <p className="mt-5 max-w-xl text-pretty text-base font-light leading-relaxed text-muted sm:text-[17px]">{fillTokens(about.heroIntro, { name: store.name, location: store.location })}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={lh("/lots")} className="group inline-flex h-[52px] items-center gap-3 rounded-full border border-line bg-white py-1 pl-1 pr-6 text-base font-semibold text-ink transition-colors hover:border-signal">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-signal text-white transition-transform group-hover:translate-x-0.5"><ArrowRight aria-hidden className="h-5 w-5" /></span>
                {t("Browse inventory")}
              </Link>
              <Link href={lh("/how-it-works")} className="btn-dark h-[52px] px-6 text-base">{t("How it works")}</Link>
            </div>
          </div>
          {heroImage && <div className="relative aspect-[4/3] min-w-0 overflow-hidden rounded-2xl bg-navy shadow-[0_8px_24px_rgba(0,55,112,0.08),0_24px_60px_rgba(0,55,112,0.12)] lg:aspect-[5/6]">
            <HeroBackground refStr={heroImage} sizes="(max-width: 1023px) calc(100vw - 48px), (max-width: 1280px) 46vw, 560px" />
          </div>}
        </div>
      </section>

      {/* Numbers — every card links to the matching listing */}
      <section className="container-pp py-12 sm:py-16">
        <h2 className="h-section mb-8">{about.statsTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="group card flex min-w-0 items-end justify-between gap-4 p-5 sm:p-6">
              <div>
                <s.icon aria-hidden className="mb-4 h-5 w-5 text-signal" />
                <p className="text-3xl font-bold tracking-[-0.02em] text-ink tabular-nums sm:text-[32px]">{s.n}</p>
                <p className="mt-2 text-sm font-light text-muted">{s.label}</p>
              </div>
              <span className="text-signal-dark"><Arrow /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick facts + phone mockup of an order being tracked */}
      <AboutGlanceSection
        brand={business.name || store.name}
        payments={checkout.paymentMethods.filter((m) => m.enabled).map((m) => t(m.name))}
        minOrderCents={store.minOrderCents ?? 0}
      />

      {/* Mission */}
      <section className="bg-sand/70">
        <div className="container-pp grid gap-6 py-12 sm:gap-10 sm:py-20 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            {about.mission.eyebrow && <p className="eyebrow mb-4">{about.mission.eyebrow}</p>}
            <h2 className="h-section">{about.mission.title}</h2>
          </div>
          <div className="space-y-5 text-base font-light leading-relaxed text-ink/80 sm:text-[17px]">
            {about.mission.paragraphs.map((para, i) => <p key={i}>{para}</p>)}
            {about.mission.linkLabel && about.mission.linkHref && (
              <SmartLink href={about.mission.linkHref} className="group inline-flex items-center gap-1 font-semibold text-signal-dark">{about.mission.linkLabel} <Arrow /></SmartLink>
            )}
          </div>
        </div>
      </section>

      {/* Sustainability */}
      <section className={`container-pp grid items-center gap-8 py-12 sm:gap-14 sm:py-20 ${about.sustainability.photo ? "md:grid-cols-[1fr_1.2fr]" : ""}`}>
        {about.sustainability.photo && <div className="pp-img rounded-2xl"><SiteImage src={about.sustainability.photo} width={720} ratio={4 / 3} sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1280px) 40vw, 500px" className="aspect-[4/3] w-full" /></div>}
        <div>
          <p className="eyebrow mb-4 gap-1.5"><Leaf aria-hidden className="h-3.5 w-3.5" /> {about.sustainability.eyebrow}</p>
          <h2 className="h-section">{about.sustainability.title}</h2>
          {about.sustainability.body && <p className="mt-4 text-base font-light leading-relaxed text-ink/80 sm:text-[17px]">{about.sustainability.body}</p>}
          {about.sustainability.linkLabel && about.sustainability.linkHref && (
            <SmartLink href={about.sustainability.linkHref} className="group mt-5 inline-flex items-center gap-1 font-semibold text-signal-dark">{about.sustainability.linkLabel} <Arrow /></SmartLink>
          )}
        </div>
      </section>

      {/* Transparent buying: rounded navy band */}
      <section className="container-pp py-6 sm:py-10">
        <div className="relative overflow-hidden rounded-2xl bg-navy px-6 py-10 text-white sm:px-10 sm:py-14">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_100%_0%,rgba(63,114,229,0.45),transparent_70%)]" />
          <div className="relative">
          {about.transparent.eyebrow && <p className="inline-flex rounded-full bg-white/12 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cfe0ff]">{about.transparent.eyebrow}</p>}
          <h2 className="mt-4 max-w-2xl text-3xl font-bold tracking-[-0.025em] sm:text-[40px] sm:leading-[1.1]">{about.transparent.title}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {about.transparent.cards.map((c, i) => {
              const Icon = TRANSPARENT_ICONS[i % TRANSPARENT_ICONS.length];
              const body = (
                <>
                  <span className="mb-4 grid h-10 w-10 place-items-center rounded-full bg-white/12"><Icon aria-hidden className="h-5 w-5 text-[#cfe0ff]" /></span>
                  <p className="text-lg font-semibold">{c.title}</p>
                  <p className="mt-1 text-sm font-light leading-relaxed text-white/75">{c.text}</p>
                  {c.href && <span className="mt-3 inline-flex items-center gap-1 text-sm text-[#cfe0ff]">{t("Learn more")} <Arrow /></span>}
                </>
              );
              return c.href ? (
                <SmartLink key={i} href={c.href} className="group rounded-xl border border-white/12 bg-white/[0.06] p-6 transition hover:bg-white/10">{body}</SmartLink>
              ) : (
                <div key={i} className="rounded-xl border border-white/12 bg-white/[0.06] p-6">{body}</div>
              );
            })}
          </div>
          </div>
        </div>
      </section>

      {/* Who buys */}
      <section className="container-pp py-10 sm:py-16">
        {about.audiences.eyebrow && <p className="eyebrow mb-4">{about.audiences.eyebrow}</p>}
        <h2 className={`h-section ${about.audiences.intro ? "" : "mb-8"}`}>{about.audiences.title}</h2>
        {about.audiences.intro && <p className="mb-8 mt-3 max-w-2xl font-light text-muted">{about.audiences.intro}</p>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {audiences.map((a) => (
            <Link key={a.slug} href={a.href} className="group card overflow-hidden transition hover:-translate-y-0.5">
              <div className="pp-img"><Photo photo={photoFor(a.slug, GUIDE_PHOTOS)} width={480} ratio={4 / 3} sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) 46vw, 380px" className="aspect-[4/3] w-full" /></div>
              <div className="p-5">
                <p className="text-lg font-semibold text-ink group-hover:text-signal-dark">{a.title}</p>
                <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted">{a.text}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-signal-dark">{t("Read the guide")} <Arrow /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Advantages */}
      <section className="bg-sand/70">
        <div className="container-pp py-10 sm:py-16">
          {about.advantages.eyebrow && <p className="eyebrow mb-4">{about.advantages.eyebrow}</p>}
          <h2 className="h-section mb-8">{about.advantages.title}</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {about.advantages.cards.map((c, i) => {
              const Icon = ADVANTAGE_ICONS[i % ADVANTAGE_ICONS.length];
              return (
                <SmartLink key={i} href={c.href || "/"} className="group card flex flex-col p-5 sm:p-6 transition hover:-translate-y-0.5">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-navy text-white"><Icon aria-hidden className="h-5 w-5" /></span>
                  <p className="mt-4 text-xl font-semibold text-ink">{c.title}</p>
                  <p className="mt-2 flex-1 text-sm text-ink/75">{c.text}</p>
                  {c.cta && <span className="mt-4 inline-flex items-center gap-1 font-semibold text-signal-dark">{c.cta} <Arrow /></span>}
                </SmartLink>
              );
            })}
          </div>
        </div>
      </section>

      <GoogleReviews business={await getSetting("business")} />
      <SiteFaq page="about" />

      {/* Thank you */}
      <section className="container-pp py-14 text-center sm:py-20">
        <h2 className="h-section">{about.thanks.title}</h2>
        {about.thanks.body && <p className="mx-auto mt-3 max-w-2xl text-ink/75">{about.thanks.body}</p>}
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-3">
          {about.thanks.cards.map((c, i) => {
            const Icon = THANKS_ICONS[i % THANKS_ICONS.length];
            return (
              <SmartLink key={i} href={c.href || "/"} className="group card p-5 text-left transition hover:-translate-y-0.5">
                <Icon aria-hidden className="mb-2 h-5 w-5 text-signal" />
                <p className="font-display text-lg font-bold group-hover:text-signal-dark">{c.title} <Arrow /></p>
                <p className="text-sm text-muted">{c.text}</p>
              </SmartLink>
            );
          })}
        </div>
      </section>
    </>
  );
}
