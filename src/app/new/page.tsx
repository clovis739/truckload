import Link from "next/link";
import { db } from "@/lib/db";
import { cachedPublic } from "@/lib/public-cache";
import { LotCard } from "@/components/LotCard";
import { JsonLd, listPageJsonLd, pageMetadata } from "@/lib/seo";
import { Pager, pageCount, pageParam } from "@/components/ui/Pager";
import { getI18n } from "@/i18n/server";
import { PageHero } from "@/components/content/PageHero";

const PER_PAGE = 24;

export const generateMetadata = () => pageMetadata({
  title: "New liquidation pallet arrivals (last 14 days)",
  description:
    "Every liquidation lot listed in the last 14 days, grouped by day: fixed-price pallets, truckloads and case packs, each manifested and graded by our team.",
  path: "/new",
});
export const dynamic = "force-dynamic";

// Lots listed in the last 14 days (cached 5 minutes; cleared when lots change).
const recentWhere = () => ({ status: "ACTIVE" as const, createdAt: { gte: new Date(Date.now() - 14 * 86400000) } });
const newTotal = cachedPublic(() => db.lot.count({ where: recentWhere() }), "new-total");
const newLots = cachedPublic((page: number) => db.lot.findMany({
  where: recentWhere(),
  include: { category: true, seller: true },
  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  skip: (page - 1) * PER_PAGE,
  take: PER_PAGE,
}), "new-lots");

export default async function NewArrivals({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { t, lh } = await getI18n();
  const total = await newTotal();
  const page = pageParam((await searchParams).page, pageCount(total, PER_PAGE));
  const lots = await newLots(page);

  const groups = new Map<string, typeof lots>();
  for (const l of lots) {
    const days = Math.floor((Date.now() - l.createdAt.getTime()) / 86400000);
    const key = days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : "Last week";
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }

  return (
    <>
      <JsonLd data={listPageJsonLd(t("New arrivals"), lh("/new"), lots.map((l) => ({ name: l.title, path: lh(`/lots/${l.slug}`) })))} />
    <PageHero bg="boxesOnPallets" size="sm" title={t("New arrivals")} subtitle={t("{n} lots listed in the last 14 days. Fresh lots sell fastest — check back daily.", { n: total })} />
    <div className="container-pp py-10">

      {[...groups.entries()].map(([label, items]) => (
        <section key={label} className="mb-12">
          <h2 className="mb-4 font-display text-xl font-bold">{t(label)} <span className="text-sm font-normal text-muted">· {t(items.length === 1 ? "{n} lot" : "{n} lots", { n: items.length })}</span></h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{items.map((l) => <LotCard key={l.id} lot={l} />)}</div>
        </section>
      ))}
      <Pager base="/new" page={page} perPage={PER_PAGE} total={total} className="-mt-2" />
      {lots.length === 0 && <p className="card p-6 sm:p-10 text-center text-muted">{t("Nothing new in the last two weeks.")} <Link href={lh("/lots")} className="font-semibold text-signal-dark">{t("Browse all lots")}</Link></p>}
    </div>
    </>
  );
}
