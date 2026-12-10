# Indexable sitemap policy

Public sitemap: https://primesourceliquidators.com/sitemap.xml

The inventory/content snapshot contains 466 canonical URLs, including all 267 currently indexable products. Twenty-four empty listing URLs were removed from the previous 490-URL sitemap: nine category pages, two collections and the case-pack listing, each in English and Spanish. Empty/hidden category pages, empty collections and the empty case-pack section now send `noindex`; they become eligible again when their matching active inventory exists.

The sitemap excludes private/account/transactional/authentication routes, search/filter/query/preview URLs, status/maintenance/offline screens, redirects, draft or explicitly noindex content, hidden/empty categories, empty collections and English-product Spanish duplicates. Recent sold-out listings follow the existing 30-day indexing window shared with product metadata; older sold-out products are excluded. Public quote-only product detail pages remain eligible. Source metadata does not override this store's canonical URLs.

Published blog category entries require at least one indexable published post. Hreflang references are generated only for retained bilingual pages. Product image entries now recognize the current 24-character local photo filenames (including JPG), preserving 1,004 gallery references rather than dropping them from image discovery.

The live pre-change audit checked all 223 non-product sitemap URLs: all returned HTTP 200 with no `noindex` or conflicting canonical. The cleanup therefore targets empty listing pages in addition to the existing exclusion rules. A non-network fixture test exercises the actual sitemap generator with empty collections/categories, noindex content, draft/expired products, malformed private/filtered paths and supported image paths.

Checks: `node --import tsx scripts/check-sitemap-indexing.mjs`, TypeScript, and `node --env-file=.env --import tsx scripts/export-sitemap.mjs`. The export saves the actual generated XML in `docs/sitemap.xml`; production serves the dynamic route at `/sitemap.xml`. Removing a URL from a sitemap does not itself remove an already indexed search result; Google must recrawl the page's `noindex` response.
