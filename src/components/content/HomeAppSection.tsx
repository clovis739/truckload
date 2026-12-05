import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, Heart, Home, Package, Search, ShoppingCart, Smartphone, Tag, Truck, User } from "lucide-react";
import type { LotCardData } from "@/components/LotCard";
import { ProductPhoto } from "@/components/lot/ProductPhoto";
import { lotCover } from "@/lib/lotImages";
import { money, pctOfRetail, isQuoteOnly } from "@/lib/format";
import { getI18n } from "@/i18n/server";

type Category = { id: string; slug: string; name: string; lotCount: number };

/**
 * Home page "shop from your phone" band: a CSS phone mockup showing the store with real lots, next to copy,
 * feature chips and category chips. The site is an installable web app (src/app/manifest.ts), so the copy
 * talks about adding it to the home screen rather than an app-store app.
 */
export async function HomeAppSection({ lots, categories, brand }: { lots: LotCardData[]; categories: Category[]; brand: string }) {
  const { t, lh } = await getI18n();
  if (lots.length === 0) return null;
  const [hero, ...rest] = lots;
  const heroCover = lotCover(hero, 480, 16 / 10);
  const rows = rest.slice(0, 3);
  const cats = categories.filter((c) => c.lotCount > 0).slice(0, 8);

  const features: [typeof Tag, string][] = [
    [Tag, t("Fixed prices")],
    [BadgeCheck, t("Condition graded")],
    [Package, t("Load details & photos")],
    [Truck, t("$100 flat shipping")],
    [Heart, t("Save favorites")],
    [Bell, t("New lots weekly")],
  ];

  return (
    <section id="shop-on-your-phone" className="relative overflow-hidden bg-sand/60">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_60%_at_15%_50%,rgba(63,114,229,0.14),transparent_70%)]" />
      <div className="container-pp relative grid grid-cols-1 items-center gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
        {/* Phone mockup */}
        <div className="relative mx-auto w-full max-w-[300px] lg:order-none">
          <div aria-hidden className="absolute -inset-8 -z-0 rounded-[3rem] bg-linear-to-br from-tint via-white/0 to-signal/10 blur-2xl" />
          <div className="pp-mock pp-mock-a relative rounded-[2.6rem] bg-ink p-2.5 shadow-[0_30px_60px_rgba(0,32,95,0.25),0_10px_20px_rgba(0,32,95,0.12)] ring-1 ring-white/10">
            <div className="relative overflow-hidden rounded-[2.1rem] bg-white" role="img" aria-label={t("{brand} on a phone", { brand })}>
              {/* Status bar + notch */}
              <div className="relative flex h-8 items-center justify-between px-6 text-[10px] font-semibold text-ink">
                <span>9:41</span>
                <span aria-hidden className="absolute left-1/2 top-1.5 h-5 w-20 -translate-x-1/2 rounded-full bg-ink" />
                <span className="flex items-center gap-1"><span className="h-2 w-3.5 rounded-[2px] border border-ink/70" /></span>
              </div>
              {/* App bar */}
              <div className="flex items-center justify-between px-4 pb-2 pt-1">
                <p className="truncate text-[15px] font-extrabold tracking-[-0.03em] text-ink">{brand}</p>
                <span className="relative grid h-7 w-7 place-items-center rounded-full bg-sand"><ShoppingCart aria-hidden className="h-3.5 w-3.5 text-ink" /><span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-signal" /></span>
              </div>
              <div className="px-4">
                <div className="flex h-8 items-center gap-2 rounded-full bg-sand px-3 text-[10px] text-muted"><Search aria-hidden className="h-3 w-3" />{t("Search by product, brand or SKU")}</div>
              </div>
              {/* Category chips */}
              <div className="mt-2.5 flex gap-1.5 overflow-hidden px-4">
                {[t("All"), ...cats.slice(0, 3).map((c) => c.name)].map((c, i) => (
                  <span key={c} className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold ${i === 0 ? "bg-navy text-white" : "bg-sand text-ink"}`}>{c}</span>
                ))}
              </div>
              {/* Featured lot */}
              <div className="mx-4 mt-3 overflow-hidden rounded-xl border border-line">
                <div className="relative h-24 bg-sand">
                  <ProductPhoto src={heroCover.src} sourceSrc={heroCover.sourceSrc} alt="" width={480} height={300} className="h-24 w-full" />
                  <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.06em] text-ink">{t("Just listed")}</span>
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-1 text-[11px] font-semibold text-ink">{hero.title}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[13px] font-bold text-ink tabular-nums">{isQuoteOnly(hero) ? t("Contact for price") : money(hero.priceCents)}</span>
                    {pctOfRetail(hero.priceCents, hero.msrpCents) > 0 && <span className="rounded-full bg-tint px-1.5 py-0.5 text-[8px] font-semibold text-signal-dark">{t("{n}% of retail", { n: pctOfRetail(hero.priceCents, hero.msrpCents) })}</span>}
                  </div>
                </div>
              </div>
              {/* Lot list */}
              <ul className="mt-2 space-y-1.5 px-4 pb-3">
                {rows.map((l) => {
                  const c = lotCover(l, 80, 1);
                  return (
                    <li key={l.slug} className="flex items-center gap-2 rounded-lg border border-line p-1.5">
                      <span className="h-8 w-8 shrink-0 overflow-hidden rounded-md bg-sand"><ProductPhoto src={c.src} sourceSrc={c.sourceSrc} alt="" width={64} height={64} className="h-8 w-8" /></span>
                      <span className="min-w-0 flex-1 truncate text-[10px] text-ink">{l.title}</span>
                      <span className="shrink-0 text-[10px] font-bold text-ink tabular-nums">{isQuoteOnly(l) ? t("Contact for price") : money(l.priceCents)}</span>
                    </li>
                  );
                })}
              </ul>
              {/* Tab bar */}
              <div className="flex items-center justify-around border-t border-line px-4 pb-4 pt-2 text-muted">
                {[Home, Search, Heart, User].map((Icon, i) => <Icon key={i} aria-hidden className={`h-4 w-4 ${i === 0 ? "text-signal" : ""}`} />)}
              </div>
              <span aria-hidden className="absolute bottom-1.5 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-ink/80" />
            </div>
          </div>
          {/* Floating chip on the phone */}
          <div className="pp-mock pp-mock-b absolute -right-4 top-24 hidden items-center gap-2 rounded-full bg-white px-3 py-2 text-[11px] font-semibold text-ink shadow-[0_10px_30px_rgba(0,55,112,0.16)] sm:inline-flex lg:-right-10">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-moss text-white"><BadgeCheck aria-hidden className="h-3 w-3" /></span>
            {t("Added to cart")}
          </div>
        </div>

        {/* Copy + chips */}
        <div className="min-w-0">
          <p className="eyebrow"><Smartphone aria-hidden className="mr-1.5 h-3.5 w-3.5" />{t("Shop on the go")}</p>
          <h2 className="h-section mt-4">{t("Your next pallet, one tap away")}</h2>
          <p className="mt-3 max-w-xl font-light text-muted sm:text-[17px]">
            {t("Browse new lots, check manifests and check out from any phone. Add {brand} to your home screen for app-style access — no download needed.", { brand })}
          </p>

          <ul className="mt-6 flex flex-wrap gap-2">
            {features.map(([Icon, label]) => (
              <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-[13px] font-medium text-ink shadow-[0_1px_2px_rgba(0,55,112,0.05)]">
                <Icon aria-hidden className="h-4 w-4 text-signal" />{label}
              </li>
            ))}
          </ul>

          {cats.length > 0 && (
            <div className="mt-8">
              <p className="label">{t("Jump to a category")}</p>
              <div className="flex flex-wrap gap-2">
                {cats.map((c) => (
                  <Link key={c.id} href={lh(`/c/${c.slug}`)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-navy/5 px-3.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-navy hover:text-white">
                    {t(c.name)} <span className="text-xs opacity-60 tabular-nums">{c.lotCount}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <Link href={lh("/lots")} className="group mt-8 inline-flex h-[52px] items-center gap-3 rounded-full border border-line bg-white py-1 pl-1 pr-6 text-base font-semibold text-ink transition-colors hover:border-signal">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-signal text-white transition-transform group-hover:translate-x-0.5"><ArrowRight aria-hidden className="h-5 w-5" /></span>
            {t("Browse inventory")}
          </Link>
        </div>
      </div>
    </section>
  );
}
