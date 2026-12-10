import Link from "next/link";
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";
import { COLLECTIONS } from "@/lib/collections";
import { Photo } from "@/components/Photo";
import { COLLECTION_PHOTOS, photoFor } from "@/content/photos";
import { NextIcon } from "@/components/Icons";
import { JsonLd, listPageJsonLd, pageMetadata } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { PageHero } from "@/components/content/PageHero";

export const generateMetadata = () => pageMetadata({
  title: "Curated liquidation pallet collections",
  description:
    "Curated groups of liquidation lots for specific store types, budgets and seasons: bin store starters, pallets under $1,000, truckloads and more.",
  path: "/collections",
});
export const dynamic = "force-dynamic";

/** Active-lot count per collection (cached 5 min; cleared when lots change). */
const collectionCounts = cachedPublic(() => Promise.all(COLLECTIONS.map((c) => db.lot.count({ where: { ...c.where, status: "ACTIVE" } }))), "collection-counts");

export default async function CollectionsPage() {
  const { t, lh } = await getI18n();
  const counts = await collectionCounts();
  return (
    <>
      <JsonLd data={listPageJsonLd(t("Collections"), lh("/collections"), COLLECTIONS.map((c) => ({ name: t(c.title), path: lh(`/collections/${c.slug}`) })))} />
    <PageHero bg="storeShelf" size="sm" title={t("Collections")} subtitle={t("Curated groups of lots for specific store types, budgets and seasons.")} />
    <div className="container-pp py-10">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {COLLECTIONS.map((c, i) => (
          <Link key={c.slug} href={lh(`/collections/${c.slug}`)} className="group card overflow-hidden">
            <div className="pp-img"><Photo photo={photoFor(c.slug, COLLECTION_PHOTOS)} width={400} ratio={4 / 3} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="aspect-[4/3] w-full" /></div>
            <div className="p-4">
              <p className="font-display text-lg font-bold group-hover:text-signal-dark">{t(c.title)}</p>
              <p className="text-sm text-muted">{t(c.tagline)}</p>
              <p className="mt-2 text-xs font-semibold">{t(counts[i] === 1 ? "{n} lot" : "{n} lots", { n: counts[i] })}<NextIcon /></p>
            </div>
          </Link>
        ))}
      </div>
    </div>
    </>
  );
}
