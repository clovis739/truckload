# Locally controlled product catalog

The 369 retained products are stored in the application's own database. The storefront renders its own `/lots/<slug>` pages; original supplier URLs are provenance records and are not fetched to render those pages. Archived Jack's inventory remains excluded from this export.

All current product photographs are bundled under `public/images/`. The last two Cloudinary image references were copied, validated and replaced with local paths. Static files are included in the deployment, so `/images/products/<file>` becomes `https://primesourceliquidators.com/images/products/<file>` on the connected domain.

Catalog and stock images always use local files on our domain. The former CDN switch and mappings were removed; even a leftover `NEXT_PUBLIC_IMAGE_DELIVERY=cdn` hosting setting cannot reactivate the shared Cloudinary copies. Future admin uploads still use their configured persistent storage service; this migration covers bundled images. See `LOCAL-IMAGE-DELIVERY.md` for the shared-folder audit.

`prisma/owned-catalog.json` is a portable export containing product descriptions, prices, quantities, SKUs, classifications, image paths and manifests. It contains no customer accounts or order history. The prepared `prisma/fresh-catalog.json` snapshot is synchronized to it. Database update rollback information is retained under ignored `tmp/product-localization-1796266048548.json`.

The local files and snapshot remove supplier dependencies. Normal application operation still uses the configured PostgreSQL database; this change does not replace it with an offline database. Keep the catalog export and the `public/images` directory together when backing up or moving the application. Prices, inventory and content remain editable through Admin.

```powershell
# Verify every exported product image exists and decodes correctly, without network access.
node --import tsx scripts/check-owned-catalog.ts

# Preview any newly imported assets that still need local copies.
node --env-file=.env --import tsx scripts/localize-product-assets.ts

# Copy pending images and export the current retained catalog.
node --env-file=.env --import tsx scripts/localize-product-assets.ts --apply
```

Localization preserves product IDs, slugs, prices, quantities, statuses and existing order relationships. It stores original image bytes and modifies only product image references. An optimistic check prevents overwriting an image list changed concurrently by an administrator. Backups and downloads are completed before database image references change.
