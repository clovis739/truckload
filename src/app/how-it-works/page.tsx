import Link from "next/link";
import { CONDITIONS, money } from "@/lib/format";
import { Photo } from "@/components/Photo";
import { PHOTOS } from "@/content/photos";
import { PageHero } from "@/components/content/PageHero";
import { pageMetadata } from "@/lib/seo";
import { getBrand } from "@/lib/brand";
import { getI18n } from "@/i18n/server";

export const generateMetadata = () => pageMetadata({
  title: "How truckload & pallet liquidation buying works",
  description:
    "We source customer returns and overstock by the truckload, manifest and grade every lot, and sell direct to resellers at fixed prices with $100 flat shipping.",
  path: "/how-it-works",
});

export default async function HowItWorks() {
  const brand = await getBrand();
  const { t, lh } = await getI18n();
  return (
    <>
      <PageHero bg="warehouseWide" align="center" size="lg" eyebrow={t("The process")} title={t("How {brand} works", { brand })} subtitle={t("We source returns and overstock by the truckload, grade and manifest every lot, and sell it direct to resellers, with the condition, contents and price on every lot page.")} />

      <section className="container-pp grid gap-10 py-10 sm:py-16 lg:grid-cols-2">
        <div>
          <p className="label">{t("For buyers")}</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">{t("Buy with the full picture")}</h2>
          <ol className="mt-6 space-y-5">
            {[
              ["Create a business account", "Free for any reseller. Add your resale certificate for tax-exempt buying where it applies."],
              ["Browse and compare", "Filter by category, condition, lot size and price. Lot pages show the condition, price and, where we have one, a full manifest."],
              ["Ask before you buy", "Contact our team about photos, testing or bundle deals."],
              ["Check out", "Pay with the methods available at checkout. Add a promo code if you have one."],
              ["Receive and review", t("Shipping is $100 per order. Track your PRO number and leave a review after delivery.")],
            ].map(([h, d], i) => (
              <li key={h} className="flex gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-signal font-display font-bold text-white">{i + 1}</span>
                <span><span className="block font-display text-lg font-semibold">{t(h)}</span><span className="text-sm text-muted">{t(d)}</span></span>
              </li>
            ))}
          </ol>
          <Link href={lh("/register")} className="btn-primary mt-8">{t("Create a buyer account")}</Link>
        </div>
        <div>
          <p className="label">{t("Behind the scenes")}</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">{t("What happens behind the scenes")}</h2>
          <ol className="mt-6 space-y-5">
            {[
              ["We source", "We buy customer returns, shelf pulls and overstock from retailers and distributors."],
              ["We sort & grade", "Every load is unpacked, graded by condition and rebuilt onto pallets or into case packs."],
              ["We manifest", "Each lot is scanned so you get SKUs, quantities and retail values before you order."],
              ["We ship", "We arrange LTL, truckload or parcel delivery straight to your address."],
            ].map(([h, d], i) => (
              <li key={h} className="flex gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink font-display font-bold text-white">{i + 1}</span>
                <span><span className="block font-display text-lg font-semibold">{t(h)}</span><span className="text-sm text-muted">{t(d)}</span></span>
              </li>
            ))}
          </ol>
          <Link href={lh("/about")} className="btn-dark mt-8">{t("About us")}</Link>
        </div>
      </section>

      {/* Warehouse to your dock, in pictures */}
      <section className="container-pp pb-10 sm:pb-16">
        <div className="grid gap-4 sm:grid-cols-3">
          {([
            [PHOTOS.vanBoxes, "1. Receive", "Truckloads of returns and overstock arrive from retailers."],
            [PHOTOS.clipboard, "2. Sort & manifest", "We sort, grade and list every item before a lot goes live."],
            [PHOTOS.freightTruck, "3. Ship to you", "Wrapped pallets ship by LTL or truckload; case packs go by parcel."],
          ] as const).map(([ph, h, d]) => (
            <figure key={h} className="card overflow-hidden">
              <div className="pp-img"><Photo photo={ph} width={480} ratio={4 / 3} sizes="(max-width: 640px) 100vw, 33vw" className="aspect-[4/3] w-full" /></div>
              <figcaption className="p-4">
                <p className="font-display font-bold">{t(h)}</p>
                <p className="text-sm text-muted">{t(d)}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="conditions" >
        <div className="container-pp py-10 sm:py-14">
          <h2 className="mb-6 font-display text-2xl font-bold">{t("Condition grades")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(CONDITIONS).map(([k, c]) => (
              <div key={k} className="card p-4">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${c.tone}`}>{t(c.label)}</span>
                <p className="mt-2 text-sm text-ink/75">{t(c.note)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-pp py-10 sm:py-14 text-center">
        <h2 className="font-display text-2xl font-bold">{t("Still have questions?")}</h2>
        <p className="mt-1 text-muted">{t("Our help center covers payments, freight, disputes and selling.")}</p>
        <Link href={lh("/help")} className="btn-ghost mt-5">{t("Visit the help center")}</Link>
      </section>
    </>
  );
}
