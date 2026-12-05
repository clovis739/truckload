import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { LotCardData } from "@/components/LotCard";
import { ProductPhoto } from "@/components/lot/ProductPhoto";
import { lotCover } from "@/lib/lotImages";
import { CONDITIONS, money, pctOfRetail, isQuoteOnly } from "@/lib/format";
import { getI18n } from "@/i18n/server";

const FLOAT_SHADOW = "shadow-[0_10px_30px_rgba(0,55,112,0.14),0_2px_6px_rgba(0,55,112,0.06)]";

/**
 * Floating UI mockups layered over the hero photo: a "just listed" lot card (top left), a live
 * inventory panel (bottom right) and a "new this week" chip (top right). Built from real lots, so
 * they double as shortcuts. Hidden below `sm`, where the photo keeps its simple caption pill.
 */
export async function HeroMockups({ lots, inStock, newThisWeek }: { lots: LotCardData[]; inStock: number; newThisWeek: number }) {
  const { t, lh } = await getI18n();
  const [first, ...rest] = lots;
  if (!first) return null;
  const firstCover = lotCover(first, 160, 1);
  const pct = pctOfRetail(first.priceCents, first.msrpCents);
  const rows = rest.slice(0, 3);

  return (
    <>
      {/* "Just listed" lot card */}
      <Link
        href={lh(`/lots/${first.slug}`)}
        className={`pp-mock pp-mock-a absolute -left-3 top-8 z-10 hidden w-[250px] rounded-2xl border border-white/70 bg-white/95 p-3 backdrop-blur sm:block lg:-left-10 ${FLOAT_SHADOW} hover:border-signal/40`}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-signal-dark">
            <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" /></span>
            {t("Just listed")}
          </span>
          {CONDITIONS[first.condition]?.label && <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] text-muted">{t(CONDITIONS[first.condition].label)}</span>}
        </div>
        <div className="mt-2.5 flex gap-3">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-sand">
            <ProductPhoto src={firstCover.src} sourceSrc={firstCover.sourceSrc} alt="" width={112} height={112} className="h-14 w-14" />
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">{first.title}</p>
            <p className="mt-1 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-[15px] font-bold text-ink">{isQuoteOnly(first) ? t("Contact for price") : money(first.priceCents)}</span>
              {first.msrpCents > first.priceCents && <span className="text-[11px] text-muted line-through">{money(first.msrpCents)}</span>}
            </p>
          </div>
        </div>
        {pct > 0 && pct < 100 && (
          <div className="mt-3">
            <div className="flex justify-between text-[10px] text-muted"><span>{t("Price vs. retail")}</span><span className="font-semibold text-moss">{pct}%</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-linear-to-r from-signal to-[#3f72e5]" style={{ width: `${Math.max(pct, 6)}%` }} /></div>
          </div>
        )}
      </Link>

      {/* "New this week" chip */}
      {newThisWeek > 0 && (
        <div className={`pp-mock pp-mock-b absolute -right-3 -top-4 z-10 hidden items-center gap-2 rounded-full bg-navy px-3.5 py-2 text-xs font-medium text-white sm:inline-flex lg:-right-6 ${FLOAT_SHADOW}`}>
          <span className="grid h-5 w-5 place-items-center rounded-full bg-white/15 text-[10px] font-bold tabular-nums">+{newThisWeek}</span>
          {t("new this week")}
        </div>
      )}

      {/* Live inventory panel */}
      {rows.length > 0 && (
        <div className={`pp-mock pp-mock-c absolute -bottom-8 -right-3 z-10 hidden w-[280px] rounded-2xl border border-white/70 bg-white/95 p-3.5 backdrop-blur sm:block lg:-right-8 ${FLOAT_SHADOW}`}>
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-semibold text-ink">{t("Live inventory")}</p>
            <span className="rounded-full bg-tint px-2 py-0.5 text-[10px] font-medium text-signal-dark tabular-nums">{t("{n} in stock", { n: inStock })}</span>
          </div>
          <ul className="mt-2.5 divide-y divide-line">
            {rows.map((l) => {
              const c = lotCover(l, 80, 1);
              return (
                <li key={l.slug}>
                  <Link href={lh(`/lots/${l.slug}`)} className="group/row flex items-center gap-2.5 py-2">
                    <span className="h-8 w-8 shrink-0 overflow-hidden rounded-md bg-sand"><ProductPhoto src={c.src} sourceSrc={c.sourceSrc} alt="" width={64} height={64} className="h-8 w-8" /></span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-ink group-hover/row:text-signal-dark">{l.title}</span>
                    <span className="shrink-0 text-[12px] font-semibold text-ink tabular-nums">{isQuoteOnly(l) ? t("Contact for price") : money(l.priceCents)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href={lh("/lots")} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-signal-dark hover:underline">
            {t("Browse inventory")} <ArrowRight aria-hidden className="h-3 w-3" />
          </Link>
        </div>
      )}
    </>
  );
}
