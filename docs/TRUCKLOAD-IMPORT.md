# Truckload import — 3 December 2026

Sources supplied by the owner:

- https://www.liquidation4sale.com/truckloads
- https://orotexliquidation.com/truckload/

Eleven truckload offers were added, preserving all 594 existing database records. Eight priced Liquidation4Sale offers are active. Three Orotex offers are drafts pending confirmed full-truckload prices, quantities and availability. The retained catalog now contains 361 products; 244 retired Jack's records remain archived separately.

| Source | Offer | Origin/terms | State |
| --- | --- | --- | --- |
| Liquidation4Sale | Premium BIN Store | FOB TX | Active |
| Liquidation4Sale | Target electronics | FOB NC or TX | Active |
| Liquidation4Sale | E-commerce undeliverable smalls, short load | FOB TX | Active |
| Liquidation4Sale | Amazon mediums | FOB TX | Active |
| Liquidation4Sale | Lowe's general merchandise | FOB NC | Active |
| Liquidation4Sale | Amazon LPN health/personal care, manifested | FOB TX | Active |
| Liquidation4Sale | Amazon LPN shoes | FOB TX | Active |
| Liquidation4Sale | Best Buy appliances/electronics | FOB TX | Active |
| Orotex | Men's dress shirts, full load | EXW Hialeah, Florida | Draft |
| Orotex | LVS special-edition jeans, truckload allocation | EXW Hialeah, Florida | Draft |
| Orotex | Mixed family clothing, truckload allocation | EXW Hialeah, Florida | Draft |

The jeans and family clothing pages offer pallets and truckloads. Per-pallet quantities are retained as per-pallet facts; total truckload configuration is unspecified. The $2,000 family clothing reference is for 1,000 pieces, not a full truckload. Orotex's Ex Works terms are preserved rather than replaced with FOB.

Descriptions use original wording and retain the available factual specifications, assortment examples, condition, configuration, source program, estimated unit costs/retail values, shipping origin and manifest availability. Unsupported marketing guarantees are not turned into site guarantees. Original source captures remain in ignored `tmp/truckload-sources` for review.

Forty-two image URLs were downloaded, yielding 38 distinct new files and 41 gallery references after removing one duplicate within a gallery. Images retain their original bytes/formats in `public/images/products` and use our domain when deployed. Supplier URLs remain provenance records.

No measured weights or allocation-specific downloadable manifests were provided. The manifested Amazon load retains that supplier statement and explains that the actual document must be requested. Quantity ranges and minimums remain text; exact numeric counts are left unset when unsupported. Stock flags reflect the fetched source and require confirmation for fulfillment.

## Repeat the workflow

```powershell
node scripts/fetch-truckload-products.mjs
node --env-file=.env --import tsx scripts/import-truckload-products.ts          # preview
node --env-file=.env --import tsx scripts/import-truckload-products.ts --apply
node --env-file=.env --import tsx scripts/localize-product-assets.ts --apply
node --import tsx scripts/check-truckload-import.ts
node --import tsx scripts/check-owned-catalog.ts
node --import tsx scripts/check-merchant-feed.ts
```

Fetching uses public pages and literal public frontend data without executing supplier scripts. Orotex's closed API is not used. Supplier lead, booking and checkout forms are not submitted. Existing supplier SKUs are skipped on repeat imports so admin edits are preserved.

Future imports should capture all available product facts and actual photographs, retain real FOB/EXW terms, keep per-pallet/per-unit prices distinct from complete-load prices, explicitly mark missing facts and keep unpriced offers as drafts. Never substitute the site's dummy business address for a supplier's shipping origin.

The owned catalog export and fresh catalog preparation include these offers. Merchant feeds accept their original-format local photos and exclude drafts. Confirm the allocation, full-load price and available quantity in Admin before publishing an Orotex draft.
