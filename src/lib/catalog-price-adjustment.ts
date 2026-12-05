export type CatalogPriceAdjustment = { amountCents:number; belowPriceCents?:number };

/** Threshold compares the base selling price before adjustment. Zero denotes a quote, not a free product. */
export function adjustedCatalogPrice(basePriceCents:number, adjustment?:CatalogPriceAdjustment):number {
  if(basePriceCents<=0||!adjustment)return basePriceCents;
  return adjustment.belowPriceCents===undefined||basePriceCents<adjustment.belowPriceCents
    ? basePriceCents+adjustment.amountCents
    : basePriceCents;
}
