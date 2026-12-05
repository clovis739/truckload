# Local catalog image delivery

Bundled product and stock images always use same-domain `/images/` paths and their generated WebP sizes. The legacy `NEXT_PUBLIC_IMAGE_DELIVERY=cdn` setting is ignored. The old 2,899-entry CDN map, 533 stock-photo CDN references and CDN-map preparation command were removed so hosting configuration cannot accidentally reactivate them.

The Cloudinary audit found no assets under this site's `truckload/project-images/` prefix. The old upload report instead identifies 2,196 originals under the shared `palletport/project-images/` namespace, which may be used by the other project. These shared assets were not deleted. Copies existing in Cloudinary do not override local filenames or change which URLs a browser requests.

Admin-uploaded images retain their configured persistent upload storage. Their URLs and account credentials are separate from delivery of the bundled catalog, and were not deleted or disabled.

Validation: `node --import tsx scripts/check-image-delivery.mjs` verifies every selected catalog gallery and all stock-photo paths remain local even with the obsolete CDN flag set. `node --import tsx scripts/check-owned-catalog.ts` verifies all 594 local catalog originals.
