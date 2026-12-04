import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";
import { COLLECTIONS, getCollection } from "@/lib/collections";
import { LotCard } from "@/components/LotCard";
import { Pager, pageCount, pageParam } from "@/components/ui/Pager";
import { JsonLd, breadcrumbJsonLd, itemListJsonLd, pageMetadata } from "@/lib/seo";
import { getI18n } from "@/i18n/server";

type Params = Promise<{ slug: string }>;
const PER_PAGE = 24;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const c = getCollection(slug);
  const { t } = await getI18n();
  if (!c) return { title: t("Collection not found"), robots: { index: false } };
  return pageMetadata({
    title: c.title,
    description: `${t(c.tagline)} ${t("A curated collection of manifested liquidation lots, updated as new pallets are listed.")}`,
    path: `/collections/${slug}`,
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
  const { t, lh } = await getI18n();
  const total = await collectionTotal(c.slug);
  const page = pageParam((await searchParams).page, pageCount(total, PER_PAGE));
  const lots = await collectionLots(c.slug, page);
  const others = COLLECTIONS.filter((x) => x.slug !== c.slug).slice(0, 4);

  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd([{ name: "Collections", path: "/collections" }, { name: c.title, path: `/collections/${c.slug}` }]),
          itemListJsonLd(c.title, lots),
        ]}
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
