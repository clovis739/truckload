import Link from "next/link";
import { ProductPhoto } from "./lot/ProductPhoto";
import { lotCover } from "@/lib/lotImages";
import { getI18n } from "@/i18n/server";
import { CardAddToCart } from "./lot/CardAddToCart";
import { CONDITIONS, LOT_SIZES, money, pctOfRetail, isQuoteOnly } from "@/lib/format";
import { compareAtPrice } from "@/lib/sale";
import { ArrowRight } from "lucide-react";

export type LotCardData = {
  /** Needed for the card's Add to cart button (omit to show a "View lot" link instead). */
  id?: string;
  slug: string;
  title: string;
  condition: string;
  priceCents: number;
  compareAtPriceCents?: number;
  msrpCents: number;
  units: number;
  palletCount: number;
  shipsFrom: string;
  status: string;
  lotSize?: string;
  available?: number;
  images?: string | null;
  /** Main brand ("" = mixed), shown above the title. */
  brand?: string;
  category: { hue: number; name: string; slug?: string };
  seller?: { name: string; verified: boolean };
};

/**
 * Product card: photo with stock badge, title, key facts (lot #, condition, units, ships from), price and an
 * Add to cart button that works without leaving the page. The photo, the title and "View details" link to the
 * lot page; Add to cart adds the lot without leaving the page. `priority`: above-the-fold cards load the cover eagerly.
 */
export async function LotCard({ lot, priority = false }: { lot: LotCardData; priority?: boolean }) {
  const { t, lh } = await getI18n();
  const pct = pctOfRetail(lot.priceCents, lot.msrpCents);
  const was = compareAtPrice(lot);
  const discount = was ? Math.round((1 - lot.priceCents / was) * 100) : 0;
  const cover = lotCover(lot);
  const quoteOnly = isQuoteOnly(lot);
  const soldOut = lot.status !== "ACTIVE" && !quoteOnly;
  const stock = lot.available ?? 1;
  const perUnit = lot.units > 0 ? Math.round(lot.priceCents / lot.units) : 0;
  const href = lh(`/lots/${lot.slug}`);

  const category = lot.category?.name ?? "";
  const meta = [
    lot.shipsFrom ? `${t("FOB")} ${shortPlace(lot.shipsFrom)}` : "",
    lot.palletCount > 1 ? t("{n} pallets", { n: lot.palletCount }) : "",
    lot.units > 0 ? `${t("Qty")} ${lot.units.toLocaleString()}` : "",
  ].filter(Boolean);

  return (
    <article className="group card flex flex-col overflow-hidden hover:-translate-y-0.5">
      <Link prefetch={false} href={href} aria-label={t("View details: {title}", { title: lot.title })} className="pp-img block bg-sand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <ProductPhoto
          src={cover.src}
          sourceSrc={cover.sourceSrc}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 320px"
          alt=""
          width={640}
          height={400}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding={priority ? undefined : "async"}
          className="aspect-[16/11] w-full bg-sand object-cover"
        />
        {/* Tags: condition (white pill) + lot size (navy pill), like the reference lot cards. */}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink">
            {soldOut ? t("Sold out") : CONDITIONS[lot.condition]?.label ? t(CONDITIONS[lot.condition].label) : lot.condition}
          </span>
          {lot.lotSize && (
            <span className="rounded-full bg-navy px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-white">
              {LOT_SIZES[lot.lotSize]?.label ? t(LOT_SIZES[lot.lotSize].label) : lot.lotSize}
            </span>
          )}
        </span>
        {!soldOut && (discount > 0 || lot.msrpCents > 0) && (
          <span className="absolute bottom-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-signal-dark">
            {discount > 0 ? t("{n}% off", { n: discount }) : `${pct}% of retail`}
          </span>
        )}
        {!soldOut && stock > 1 && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-moss">{t("{n} in stock", { n: stock })}</span>
        )}
        {soldOut && <span className="absolute inset-0 bg-white/50" />}
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
        {(category || lot.brand) && (
          <p className="truncate text-[11px] font-normal uppercase tracking-[0.04em] text-muted">
            {[category, lot.brand].filter(Boolean).join(" · ")}
          </p>
        )}
        <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">
          <Link prefetch={false} href={href} className="line-clamp-2 hover:text-signal-dark focus-visible:outline-2 focus-visible:outline-signal">
            {lot.title}
          </Link>
        </h3>
        {meta.length > 0 && (
          <ul className="flex min-w-0 flex-wrap gap-1.5">
            {meta.map((m, i) => (
              <li key={i} className="inline-flex min-w-0 max-w-full items-center rounded-md border border-line bg-white px-2 py-0.5 text-[12px] font-normal text-ink/80">
                <span className="truncate">{m}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3">
          <div className="min-w-0">
            <p className="text-[22px] font-bold leading-none tracking-[-0.02em] text-ink tabular-nums">{quoteOnly ? t("Contact for price") : money(lot.priceCents)}</p>
            {was > 0 ? (
              <p className="mt-1 text-xs text-muted"><span className="line-through decoration-muted/60">{money(was)}</span></p>
            ) : perUnit ? (
              <p className="mt-1 text-xs text-muted">{money(perUnit)}/{t("unit")}</p>
            ) : null}
          </div>
          <Link prefetch={false} href={href} tabIndex={-1} className="tap inline-flex shrink-0 items-center gap-1 text-sm text-signal hover:text-signal-dark">
            {t("View lot")} <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {soldOut ? (
          <span className="inline-flex h-10 w-full items-center justify-center rounded-full bg-sand text-sm font-semibold text-muted">{t("Sold out")}</span>
        ) : quoteOnly ? (
          <Link prefetch={false} href={href} className="btn-ghost h-10 w-full text-sm">{t("Request a quote")}</Link>
        ) : lot.id ? (
          <CardAddToCart lotId={lot.id} title={lot.title} />
        ) : null}
      </div>
    </article>
  );
}

/** "12 Main St, Columbus, OH 43201, USA" → "Columbus, OH"; a country-only value ("United States") → "USA". */
function shortPlace(address: string) {
  const parts = address.split(",").map((p) => p.trim()).filter((p) => p && !/^(usa|us|united states)$/i.test(p));
  if (parts.length >= 3) return `${parts[parts.length - 2]}, ${parts[parts.length - 1].replace(/\s*\d{5}(-\d{4})?$/, "")}`;
  return parts.join(", ") || "USA";
}
