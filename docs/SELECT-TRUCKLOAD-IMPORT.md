# Select Liquidation truckloads — 3 December 2026

Source: https://selectliquidation.com/collections/all-truckloads

Eight offers were selected from the public 53-product collection. Their single-variant prices were imported after verifying the storefront currency is USD. All eight were marked available in the source snapshot and imported as active listings. The importer preserved the 605 previously existing database records, including the earlier truckloads and retired Jack's inventory.

| Offer | Published merchandise price | Published distribution locations |
| --- | --- | --- |
| Whatnot Truckloads | $18,000 | Ohio, Pennsylvania, North Carolina, Kentucky |
| Mixed Grocery | $16,500 | Georgia, New Jersey, Texas, North Carolina |
| Walmart Bicycles | $10,800 | New York, California, Texas, South Carolina |
| Wayfair Bulk | $8,500 | New York, Tennessee, Kansas, New Mexico |
| WEN Tools | $22,500 | Ohio, Indiana, Iowa |
| Mixed Baby Products | $16,000 | Ohio, Arkansas |
| Kohl's Apparel | $16,500 | Maryland, Georgia |
| Walmart Appliances | $11,800 | Florida, South Dakota, Nebraska, Maine |

All available product photos were downloaded, decoded for validation and stored under `public/images/products`. Galleries use own-domain URLs. Original public product captures are in ignored `tmp/select-truckloads`; original descriptions are rewritten into detailed factual descriptions rather than copied as supplier advertising.

Quantity/configuration, source retailer, shipping locations, condition and estimated retail values are preserved in each description. The description additionally keeps all listed merchandise categories and brand examples. No itemized allocation manifests, measured weights or exact allocation quantities are invented.

These pages list distribution origins but do not specify contractual FOB/EXW terms. Both the original location statements and this limitation are retained. Alternative locations are not collapsed to a fictitious single warehouse.

Source inconsistencies are retained explicitly: bicycles list approximately 350 in the summary versus an average of 300 and possible shipping capacity of 450 in the narrative; baby merchandise gives 24–26 pallets versus 24 in the narrative; appliances and apparel give differing condition descriptions. Grocery date categories remain in-date/mixed-date as listed, with item-level dates unverified. Approximate counts remain text rather than becoming false exact numeric inventory counts.

## Repeat

```powershell
npm run catalog:fetch-select
npm run catalog:import-truckloads              # preview only
npm run catalog:import-truckloads -- --apply
npm run catalog:localize -- --apply
npm run catalog:truckloads:check
npm run catalog:local:check
node scripts/check-truckload-preparation.cjs
```

The shared source snapshot now contains 19 truckloads from three suppliers. Each fetcher preserves other suppliers' records. Repeated imports skip existing external SKUs so admin edits are retained. Fresh catalog preparation preserves Select's actual origins, prices and descriptions. The retained portable catalog now contains 369 products; retired Jack's inventory remains excluded.
