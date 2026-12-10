import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";
import { COLLECTIONS, getCollection } from "@/lib/collections";
import { LotCard } from "@/components/LotCard";
import { Pager, pageCount, pageParam } from "@/components/ui/Pager";
import { JsonLd, breadcrumbJsonLd, faqJsonLd, itemListJsonLd, pageMetadata, webPageJsonLd } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { getBrand } from "@/lib/brand";

type Params = Promise<{ slug: string }>;
const PER_PAGE = 24;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const c = getCollection(slug);
  const { t } = await getI18n();
  if (!c) return { title: t("Collection not found"), robots: { index: false } };
  return pageMetadata({
    title: c.seoTitle ?? c.title,
    description: c.seoDescription ?? `${t(c.tagline)} ${t("A curated collection of manifested liquidation lots, updated as new pallets are listed.")}`,
    path: `/collections/${slug}`,
    noIndex: (await collectionTotal(slug)) === 0,
  });
}

// Public reads, cached 5 minutes and cleared when lots change. Keyed by slug (the filter is rebuilt inside).
const collectionTotal = cachedPublic((slug: string) => db.lot.count({ where: { ...getCollection(slug)!.where, status: "ACTIVE" } }), "collection-total");
const collectionLots = cachedPublic((slug: string, page: number) => {
  const c = getCollection(slug)!;
  return db.lot.findMany({
    where: { ...c.where, status: "ACTIVE" },
    include: { category: true, seller: true },
    orderBy: [c.orderBy ?? { createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
  });
}, "collection-lots");

export default async function CollectionPage({ params, searchParams }: { params: Params; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const c = getCollection(slug);
  if (!c) notFound();
  const [{ t, lh }, brand] = await Promise.all([getI18n(), getBrand()]);
  const total = await collectionTotal(c.slug);
  const page = pageParam((await searchParams).page, pageCount(total, PER_PAGE));
  const lots = await collectionLots(c.slug, page);
  const others = COLLECTIONS.filter((x) => x.slug !== c.slug).slice(0, 4);
  const faq = (c.faq ?? []).map((f) => ({ q: t(f.q), a: t(f.a) }));

  return (
    <>
      <JsonLd
        data={[
          webPageJsonLd("CollectionPage", t(c.seoTitle ?? c.title), lh(`/collections/${c.slug}`), t(c.seoDescription ?? c.tagline)),
          breadcrumbJsonLd([{ name: t("Collections"), path: lh("/collections") }, { name: t(c.title), path: lh(`/collections/${c.slug}`) }]),
          itemListJsonLd(t(c.title), lots),
          ...(faq.length ? [faqJsonLd(faq)] : []),
        ].filter((x) => x !== null)}
      />
      <section style={{ background: `hsl(${c.hue} 45% 92%)` }}>
        <div className="container-pp py-12">
          <nav className="mb-2 text-xs text-muted"><Link href={lh("/collections")} className="hover:underline">{t("Collections")}</Link> / {t(c.title)}</nav>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">{t(c.title)}</h1>
          <p className="mt-1 max-w-xl text-ink/70">{t(c.tagline)}</p>
          <p className="mt-3 text-sm font-semibold">{t(total === 1 ? "{n} lot" : "{n} lots", { n: total })}</p>
        </div>
      </section>
      <div className="container-pp py-10">
        {lots.length ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{lots.map((l) => <LotCard key={l.id} lot={l} />)}</div>
            <Pager base={`/collections/${c.slug}`} page={page} perPage={PER_PAGE} total={total} />
          </>
        ) : (
          <p className="card p-6 sm:p-10 text-center text-muted">{t("No lots in this collection right now.")}</p>
        )}
        {(c.intro?.length || faq.length) ? (
          <section className="mt-14 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {c.intro?.length ? (
              <div className="min-w-0">
                <h2 className="font-display text-xl font-bold">{t("About these lots")}</h2>
                {c.intro.map((para) => <p key={para} className="mt-3 text-pretty leading-relaxed text-ink/80">{t(para)}</p>)}
                {c.retailer && (
                  <p className="mt-4 text-xs text-muted">
                    {t("{brand} is an independent liquidation seller and is not affiliated with or endorsed by {retailer}. Retailer names describe where the goods came from.", { brand, retailer: c.retailer })}
                  </p>
                )}
              </div>
            ) : null}
            {faq.length ? (
              <div className="min-w-0">
                <h2 className="font-display text-xl font-bold">{t("Common questions")}</h2>
                <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                  {faq.map((f) => (
                    <details key={f.q} className="group p-4 [&_summary::-webkit-details-marker]:hidden">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-semibold">
                        <h3 className="min-w-0 text-[15px]">{f.q}</h3>
                        <span aria-hidden className="mt-0.5 shrink-0 text-muted transition-transform group-open:rotate-45">+</span>
                      </summary>
                      <p className="mt-2 text-sm leading-relaxed text-ink/80">{f.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
        <h2 className="mb-4 mt-14 font-display text-xl font-bold">{t("More collections")}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {others.map((o) => (
            <Link key={o.slug} href={lh(`/collections/${o.slug}`)} className="rounded-2xl p-4 font-display font-semibold hover:underline" style={{ background: `hsl(${o.hue} 45% 92%)` }}>{t(o.title)}</Link>
          ))}
        </div>
      </div>
    </>
  );
}
