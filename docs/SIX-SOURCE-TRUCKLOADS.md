# Six-source truckload capture

## Current owner-selected catalog

The latest owner-requested expansion brings the current catalog to **209 listings: 196 ACTIVE and 13 QUOTE_ONLY**. It adds 38 current supplier offers (22 additional truckloads discovered beyond the specials page, plus 16 previously removed source listings restored at the owner's request). The original 171 products retain their prices and content; an existing electronics gallery gained 11 additional source photos. Across the current catalog there are **594 unique local images, used in 655 gallery entries**. All source-provided descriptions/specifications and the 19 downloadable manifest files remain captured; unpublished quantities, weights or allocation manifests are not invented.

`scripts/fetch-all-truckloads.mjs --expand` also searches public supplier sitemaps and broader Shopify catalogs, deduplicates supplier codes and merges alternate product galleries. `scripts/expand-truckload-catalog.ts` previews new entries and missing gallery photos; `--apply` adds only missing products, applies the current owner price rule to new prices, extends the selected catalog and removes retired redirects for restored listings. Existing product prices, orders and native customer reviews are verified unchanged. See `docs/CATALOG-EXPANSION-RESULT.json` for the backup and additions. Older exact-171 replacement/correction scripts are historical maintenance operations, not synchronization jobs for the expanded catalog.

### Development review samples

The owner accepted clearly labeled fictional review examples for development. `SampleCustomerReviews` replaces the former supplier-feedback presentation on the homepage and product pages. Fifteen examples cover merchandise condition, delivery, ordering support, resale assortment and an illustrative refund claim, with 3-, 4- and 5-star scores. Every card says “Sample review,” and the section explicitly states that these are fictional development examples, not real reviews, verified purchases or service guarantees. `NODE_ENV` must equal `development` to render the component; production and test environments return no review section. Samples are never written to the customer `Review` table or review structured data. The original supplier-feedback JSON remains only as an archived source record.

### Archived supplier feedback

Review cards use decorative, locally rendered SVG avatars with varied illustrations. They are not photographs or asserted portraits of the named reviewers.

The homepage now includes all 15 summaries in a continuously scrolling horizontal loop; product pages show the matching summaries in the same carousel. It pauses on hover/keyboard focus, supports native touch/keyboard scrolling and automatically resumes after touch/wheel interaction, with no pause/resume button. Automatic motion is disabled for reduced-motion preferences. The duplicate visual track is hidden from assistive technology.

`src/content/supplier-feedback.json` contains **15 concise, attributed feedback summaries**: 5 from REMEX's public Google-review widget, 4 from Select's customer testimonials, and 6 of the most recent entries on the LiquidationReviews page linked by Truckload Liquidations. Smart Source's published customer-testimonial video is linked separately. Scandi's empty review page/theme-demo footer and Liquidation4Sale's lack of usable individual review entries are excluded. Unknown star ratings remain unknown. Sources and original review links are retained; summaries are labeled and original wording is not copied wholesale.

The former supplier-feedback presentation has been replaced by the development-only samples described above. Source metadata remains in the local content file for provenance. Neither the source archive nor the sample fixtures insert records into this store's `Review` table, change this store's seller rating, add fake purchasers, or add external reviews to this store's review structured data.

### Product merchandising copy

The owner also requested merchandising introductions on every current product. `scripts/enhance-truckload-descriptions.ts` previews these in `docs/TRUCKLOAD-COPY-PREVIEW.md`; `--apply` prepends them to the complete existing descriptions and synchronizes both portable catalog snapshots. Introductions use the title, category, listed pallet/unit counts, condition and checkout status. Quote-only and salvage wording stays appropriate to those listings. Prices, images, inventory, orders and native reviews remain unchanged. `prisma/truckload-marketing-copy.json` makes repeat runs idempotent, and `docs/TRUCKLOAD-COPY-RESULT.json` records the verified update and backup location.

### Previous catalog selection and pricing history

Before this expansion, the owner requested only the **171 newly imported listings**. `prisma/catalog-selection.json` pins those supplier identifiers; both portable catalogs contain exactly that selection. That historical selection excluded 16 previously existing source matches; this expansion restores them and supersedes the old selection with 209 listings.

The replacement removed 368 old product rows. One old product is retained only to preserve its order reference, with `status=DRAFT`, zero stock, no feature flag, and `source=ARCHIVED_ORDER_HISTORY`. The current admin inventory query excludes that archival marker; deploy the code change to apply that admin filter on hosted copies. The product is already hidden from public browsing by its draft state. Orders remain unchanged. Replacement totals and backup location are recorded in `docs/CATALOG-REPLACEMENT-RESULT.json`.

The owner then requested storefront publication and dollar conversion. The selected catalog now has **158 ACTIVE, checkout-ready listings** and **13 QUOTE_ONLY listings**. Euro prices use the ECB reference rate from 2026-12-04, **1 EUR = 1.0801 USD**, rounded to the nearest cent. Ten USD programs use explicit published configurations (identified in `scripts/publish-selected-truckloads.ts`); no unspecified per-item quantities or varying manifest totals are invented. The 13 remaining programs have no fixed full-truckload total. Their detail pages and galleries are public, with quote contact actions and no checkout or zero-price offers.

`prisma/truckload-selling-prices.json` records the pricing basis of every retained product. `docs/STOREFRONT-ROLLOUT.json` records the backup and totals. `scripts/publish-selected-truckloads.ts` previews by default; `--apply` publishes exactly the selected set after verifying every local original and responsive photo. Re-running this script reapplies these prices and the initial development allocation of one load; use it only deliberately, not as an automatic synchronization job. Normal admin edits remain available for real prices and stock.

The current owner price adjustment is **+$10,000 only where the original USD selling price is strictly below $6,000**. Exactly $6,000 and higher retain their original prices; quote-only placeholders remain unpriced. This supersedes the earlier blanket increase. The correction uses the saved pre-increase prices, retains the increase on 11 listings, and restores the other 147 fixed-price listings. The threshold is recorded in `priceAdjustment.belowPriceCents` and respected by the publishing script. See `docs/PRICE-CORRECTION-UNDER-6000.json`; the deprecated blanket script refuses to reapply after correction.

Retired product URLs redirect to their relevant category (or `/truckloads`), including `/lots/select-walmart-appliances`. Product galleries show the full image frame and all available photographs. The local asset files and application changes must be deployed together for the same behavior on the hosted site.

This import captures public listings from the exact six catalogs requested:

- https://www.scandistockliquidation.com/product-category/truckload/
- https://www.truckloadliquidations.com/truckload-specials
- https://smartsourcewholesale.com/inventory/
- https://selectliquidation.com/collections/all-truckloads
- https://www.liquidation4sale.com/truckloads
- https://remexliquidation.com/collections/truckloads-liquidation

`prisma/six-source-truckloads.json` retains source descriptions, source URLs, identifiers, prices, currencies, price bases, specifications, variants, source availability, original photo URLs, downloaded image paths, missing fields, exclusions and capture errors. The capture follows Scandi pagination and Shopify collection pagination. Liquidation4Sale's public JavaScript contains a static catalog; only literal data is decoded, with no supplier code execution. Scandi and Smart Source pallet/casepack entries are excluded when no truckload offering is established. Scandi descriptions must explicitly mention a truckload/full load or a configuration of 20–60 pallets/gaylords; membership in its truckload category alone is insufficient.

All captured product photographs are downloaded to `public/images/products/` with content-based filenames. Original downloadable manifests are saved in `public/manifests/truckloads/`, with provenance and posted dates in the capture's `documents` section. A manifest group may describe multiple loads; it is retained as a document, not misrepresented as a single priced truckload. A supplier link to an unrelated insurance form is excluded rather than published.

## Pricing and missing data

The storefront uses USD. EUR figures remain EUR in the source data and descriptions; no unapproved exchange rate or selling price is invented. Per-item, per-pallet, varying and multi-configuration prices are retained with their original basis and do not become USD whole-load checkout prices. Exact counts are populated only when published; ranges and estimates remain in the description. FOB/EXW terms are recorded only where stated. Unknown weights, allocation availability and unpublished manifest data remain explicitly unverified.

## Commands

```powershell
node scripts/fetch-all-truckloads.mjs
node scripts/fetch-all-truckloads.mjs --refresh
node scripts/check-six-source-truckloads.mjs
node --env-file=.env --import tsx scripts/import-all-truckloads.ts
node --env-file=.env --import tsx scripts/import-all-truckloads.ts --apply
```

The fetch uses cached public responses in `tmp/six-source-truckloads/` unless `--refresh` is specified. The importer previews by default and creates new rows only with `--apply`. It skips existing supplier SKUs/source URLs, backs up the existing catalog, verifies existing rows were unchanged, and appends new entries to portable catalogs. It never updates existing prices or descriptions.

**New database records are always DRAFT with zero available stock.** The database can serve the live site while downloaded assets exist only on the development machine. Deploy local images and manifests first, verify hosted assets, then review supplier pricing/availability and publish selected listings through the admin UI. EUR and quote-only records need a confirmed USD whole-load price before publication. No automated activation is performed.

The import result is in `docs/SIX-SOURCE-TRUCKLOAD-IMPORT.json`; the full capture and gallery check is `scripts/check-six-source-truckloads.mjs`. Re-running the import is safe: already imported SKUs/source URLs are skipped.
