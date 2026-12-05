/** Build a public-only snapshot; never copy users, orders, passwords or settings from the old export. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { cleanProductPhotos } from '../src/lib/product-photos';
import { WAREHOUSE_ADDRESS, withWarehouseAddress } from '../src/lib/warehouse';
import { isJaxInventory } from '../src/lib/jax-inventory';

function main() {
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
// Once the owner selects a replacement catalog, rebuilding must not restore old suppliers/products.
if (existsSync('prisma/catalog-selection.json')) {
  const allowed = new Set<string>(read('prisma/catalog-selection.json').externalSkus);
  const catalog = read('prisma/owned-catalog.json');
  catalog.products = catalog.products.filter((p: any) => allowed.has(p.externalSku));
  if (catalog.products.length !== allowed.size || new Set(catalog.products.map((p: any) => p.externalSku)).size !== allowed.size) throw Error('Selected catalog is incomplete');
  for (const p of catalog.products) for (const image of p.images) if (!image.startsWith('/') || image.includes('..') || !existsSync(`public${image}`)) throw Error(`Missing selected product image: ${p.slug}`);
  writeFileSync('prisma/fresh-catalog.json', JSON.stringify(catalog, null, 2) + '\n');
  console.log(`Prepared the owner's selected ${catalog.products.length}-product catalog. Old inventory was not restored.`);
  return;
}
const old = read('prisma/export.json');
const previous = existsSync('prisma/fresh-catalog.json') ? read('prisma/fresh-catalog.json') : { products: [] };
const skus = new Map<string, string>(previous.products.map((p: any) => [p.slug, p.sku]));
const savedPrices = new Map<string, any>(previous.products.filter((p: any) => p.compareAtPriceCents > 0).map((p: any) => [p.slug, p]));
const feed = readFileSync('docs/merchant-feed.xml', 'utf8');
for (const item of feed.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
  const slug = item[1].match(/<g:link>[^<]*\/lots\/([^<]+)<\/g:link>/)?.[1];
  const sku = item[1].match(/<g:id>([^<]+)<\/g:id>/)?.[1];
  if (slug && sku) skus.set(slug, sku);
}
const photoMap = new Map<string, string>(read('src/content/source-photos.json').map((p: any) => [p.sourceUrl, p.src]));
const cleanText = (text: string) => withWarehouseAddress(text || '', WAREHOUSE_ADDRESS)
  .replace(/Jax Wholesale\s*(?:&|and)?\s*Liquidation/gi, 'our store')
  .replace(/https?:\/\/jaxwholesaleliquidation\.com\/\S*/gi, '')
  .split('\n').filter(line => !/^(display|flex-wrap|gap|justify-content|width|text-align|border|padding|border-radius|height|margin-top|font-size|font-style|font-weight|color|border-collapse|margin|table-layout|vertical-align|background-color):/.test(line)).join('\n');
const photos = (images: string | string[]) => cleanProductPhotos(cleanProductPhotos(images).map(url => photoMap.get(url) || url));
function jaxCategory(p: any) {
  const title = p.title.toLowerCase(), category = p.category.toLowerCase();
  for (const [pattern, slug] of [[/video game|nintendo|playstation|xbox/, 'video-games'], [/power tool|dewalt|milwaukee|ryobi|hand tool/, 'tools-hardware'], [/television|\btv\b/, 'tvs-home-theater']] as const) if (pattern.test(title)) return slug;
  for (const [pattern, slug] of [[/truckload/, 'general-merchandise'], [/shoe|footwear/, 'shoes'], [/bedding|linen/, 'household-essentials'], [/apparel|women|men|kids|swimwear/, 'apparel'], [/accessor/, 'accessories-jewelry'], [/toy|baby/, 'toys-baby'], [/sport/, 'sports-outdoors'], [/season|christmas|halloween/, 'seasonal']] as const) if (pattern.test(category)) return slug;
  return 'general-merchandise';
}
const categoryById = new Map(old.Category.map((c: any) => [c.id, c.slug]));
const subById = new Map(old.Subcategory.map((s: any) => [s.id, s.slug]));
const products: any[] = old.Lot.filter((p: any) => !isJaxInventory(p)).map((p: any) => ({
  slug: p.slug, title: p.title, description: cleanText(p.description), condition: p.condition,
  priceCents: p.priceCents, msrpCents: p.msrpCents, units: p.units, palletCount: p.palletCount,
  weightLbs: p.weightLbs, available: p.available, status: p.status, featured: Boolean(p.featured),
  lotSize: p.lotSize, brand: p.brand || '', images: photos(p.images),
  categorySlug: categoryById.get(p.categoryId), subcategorySlug: subById.get(p.subcategoryId) || null,
  manifest: old.ManifestItem.filter((m: any) => m.lotId === p.id).map((m: any) => ({ sku: m.sku, name: m.name, qty: m.qty, unitMsrpCents: m.unitMsrpCents })),
}));
for (const file of ['prisma/supplier-products.json', 'prisma/goldstack-products.json']) {
  const snapshot = read(file);
  if (snapshot.products.length !== snapshot.total) throw new Error(`Incomplete snapshot: ${file}`);
  const jax = file.includes('jax-');
  for (const p of snapshot.products) products.push({
    slug: jax ? `jax-${p.slug}` : p.slug, title: p.title, description: cleanText(p.description),
    condition: jax ? /salvage/i.test(p.condition) ? 'SALVAGE' : /return/i.test(p.condition) ? 'CUSTOMER_RETURN' : /shelf.pull/i.test(p.condition) ? 'SHELF_PULL' : /new|sealed/i.test(p.condition) ? 'NEW' : 'MIXED' : p.condition,
    priceCents: p.priceCents, msrpCents: 0, units: p.units || 0, weightLbs: p.weightLbs || 0,
    palletCount: p.palletCount ?? 1, available: p.inStock === false ? 0 : p.available,
    status: p.inStock === false || p.available === 0 ? 'SOLD_OUT' : 'ACTIVE', featured: false,
    lotSize: jax ? /truckload|\bload\b/i.test(`${p.category} ${p.title}`) ? 'TRUCKLOAD' : /case pack|\bcase\b|mystery box/i.test(p.title) ? 'CASE' : 'PALLET' : p.lotSize,
    brand: p.brand || '', images: photos(p.images), categorySlug: jax ? jaxCategory(p) : p.categorySlug,
    subcategorySlug: null, externalSku: jax ? p.sku : p.externalSku, externalUrl: p.url,
    sourceCondition: jax ? p.condition : p.conditionText, sourceDelivery: cleanText(p.delivery), sourceOriginalPriceCents: p.originalPriceCents,
    manifest: [],
  });
}
for (const file of ['prisma/truckload-products.json', 'prisma/six-source-truckloads.json']) {
  if (!existsSync(file)) continue;
  const truckloads = read(file);
  if (truckloads.products.length !== truckloads.total) throw new Error('Incomplete truckload snapshot');
  for (const p of truckloads.products) {
    if (products.some(existing => existing.externalSku === p.externalSku)) continue;
    products.push({
      slug:p.slug,sku:`PP-${p.externalSku}`,externalSku:p.externalSku,externalUrl:p.url,title:p.title,description:p.description,
      condition:p.condition,sourceCondition:p.conditionText,sourceDelivery:p.delivery,priceCents:p.priceCents,compareAtPriceCents:0,msrpCents:0,
      units:p.units,palletCount:p.palletCount,weightLbs:p.weightLbs,available:p.available,status:p.status,featured:false,lotSize:p.lotSize,
      brand:p.brand,images:photos(p.images),categorySlug:p.categorySlug,subcategorySlug:null,shipsFrom:p.shipsFrom,manifest:[],
    });
  }
}
for (const p of products) {
  p.sku = skus.get(p.slug) || p.sku || `PP-${randomBytes(6).toString('hex').toUpperCase()}`;
  const saved = savedPrices.get(p.slug);
  if (saved) { p.priceCents = saved.priceCents; p.compareAtPriceCents = saved.compareAtPriceCents; }
  if (!/^(?:L4S-TL-|OROTEX-TL-|SELECT-TL-|REMEX-TL-|SCANDI-TL-|TLL-TL-|SSW-TL-)/.test(p.externalSku || '')) p.shipsFrom = WAREHOUSE_ADDRESS;
  if (!p.title || !p.description || !p.categorySlug || (p.priceCents <= 0 && p.status !== 'DRAFT')) throw new Error(`Incomplete product: ${p.slug}`);
  for (const image of p.images) if (!image.startsWith('/') || image.includes('..') || !existsSync(`public${image}`)) throw new Error(`Unverified local photo: ${p.slug}`);
}
for (const key of ['slug', 'sku', 'externalSku']) {
  const values = products.map(p => p[key]).filter(Boolean);
  if (new Set(values).size !== values.length) throw new Error(`Duplicate ${key}`);
}
// Category fields are explicitly allowlisted, too.
const categories = old.Category.map(({ name, slug, blurb, hue, group, position, image, hidden }: any) => ({ name, slug, blurb, hue, group, position, image, hidden: Boolean(hidden) }));
const subcategories = old.Subcategory.map(({ name, slug, position, categoryId }: any) => ({ name, slug, position, categorySlug: categoryById.get(categoryId) }));
writeFileSync('prisma/fresh-catalog.json', JSON.stringify({ version: 1, categories, subcategories, products }, null, 2) + '\n');
console.log(`Prepared ${products.length} products; ${products.filter(p => !p.images.length).length} retain category fallback photos. No customer data included.`);
}
main();
